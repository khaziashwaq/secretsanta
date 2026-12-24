"""Matching, repairs and the Santa's view of their recipient.

Functions that change matches expect the exchange row to be locked by the caller, who also commits.
Nothing here logs or returns a pair, except `read_assignment`, which answers the Santa.
"""

import logging
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Literal
from uuid import UUID, uuid4

from sqlalchemy import delete, exists, func, select, update
from sqlalchemy.orm import Session, aliased

from app.core.crypto import Sealed, get_address_cipher
from app.core.errors import AppError
from app.modules.exchanges.models import Exchange, Member
from app.modules.matching.models import Assignment, DeliveryAddress, MatchRun
from app.modules.matching.rules import make_ring, mend
from app.modules.matching.schemas import (
    AssignmentKind,
    AssignmentOut,
    Destination,
    Need,
    OwnDestination,
    Recipient,
)
from app.modules.notifications import service as notifications
from app.modules.sending.models import Shipment
from app.modules.sending.schemas import ShipmentOut
from app.modules.shipping.tariff import postage_between
from app.modules.trust.models import UserBlock
from app.modules.users.models import Address, UserProfile
from app.modules.wishlists import service as wishlists
from app.modules.wishlists.models import Wishlist, WishlistItem

log = logging.getLogger("app.matching")

GIVE_UP_AFTER = timedelta(hours=24)
TIME_TO_SEND = timedelta(days=3)
BACKUP_TIME = timedelta(days=7)
REMIND_BEFORE = (timedelta(hours=12), timedelta(hours=48))

_STARTED = (Assignment.status == "defaulted") | Assignment.id.in_(select(Shipment.assignment_id))

Outcome = Literal["matched", "too_few", "impossible"]


# ── Being ready ──


@dataclass
class Participant:
    member: Member
    address: Address | None  # the one a gift would go to
    needs: list[Need] = field(default_factory=list)


def participants(session: Session, exchange: Exchange, user_id: UUID | None = None) -> list[Participant]:
    """Active members and what each still needs. Everyone, or one person."""
    query = select(Member).where(Member.exchange_id == exchange.id, Member.status == "active")
    if user_id:
        query = query.where(Member.user_id == user_id)
    members = list(session.scalars(query.order_by(Member.id).execution_options(populate_existing=True)))
    users = [m.user_id for m in members]
    ideas: dict[UUID, int] = dict(
        session.execute(
            select(WishlistItem.user_id, func.count())
            .where(WishlistItem.user_id.in_(users))
            .group_by(WishlistItem.user_id)
        ).all()
    )
    chosen: dict[UUID, Address] = {}
    for address in session.scalars(
        select(Address)
        .where(Address.user_id.in_(users))
        .order_by(Address.is_default.desc(), Address.created_at)
        .execution_options(populate_existing=True)
    ):
        if exchange.allowed_states is None or address.state_code in exchange.allowed_states:
            chosen.setdefault(address.user_id, address)
    result = []
    for member in members:
        needs: list[Need] = []
        if ideas.get(member.user_id, 0) < wishlists.IDEAS_NEEDED:
            needs.append("wishlist")
        if member.user_id not in chosen:
            needs.append("address")
        result.append(Participant(member, chosen.get(member.user_id), needs))
    return result


def remind(session: Session, now: datetime) -> None:
    """Tell people who aren't ready, once two days before matching and once half a day before."""
    soon = session.scalars(
        select(Exchange).where(
            Exchange.status.in_(["voting", "review"]),
            Exchange.matching_at > now,
            Exchange.matching_at <= now + max(REMIND_BEFORE),
        )
    )
    for exchange in list(soon):
        window = min(limit for limit in REMIND_BEFORE if exchange.matching_at - now <= limit)
        unready = [p.member.user_id for p in participants(session, exchange) if p.needs]
        notifications.notify(session, unready, "reminder", exchange.id, str(window))
        session.commit()


# ── Matching ──


def blocked_pairs(session: Session, members: Iterable[Member]) -> set[frozenset[UUID]]:
    by_user = {m.user_id: m.id for m in members}
    rows = session.execute(
        select(UserBlock.blocker_id, UserBlock.blocked_id).where(
            UserBlock.blocker_id.in_(by_user), UserBlock.blocked_id.in_(by_user)
        )
    )
    return {frozenset((by_user[a], by_user[b])) for a, b in rows}


def _record(
    session: Session,
    exchange: Exchange,
    kind: str,
    now: datetime,
    *,
    ok: bool,
    admin: UUID | None = None,
    reason: str | None = None,
) -> MatchRun:
    status = "succeeded" if ok else "failed"
    run = MatchRun(
        id=uuid4(), exchange_id=exchange.id, kind=kind, status=status, triggered_by=admin, reason=reason,
        created_at=now,
    )  # fmt: skip
    session.add(run)
    session.flush()
    level = logging.INFO if ok else logging.ERROR
    log.log(level, "match run", extra={"kind": kind, "outcome": status, "exchange_id": str(exchange.id)})
    return run


def _assign(session: Session, run: MatchRun, pairs: dict[UUID, UUID]) -> None:
    session.add_all(
        Assignment(
            exchange_id=run.exchange_id,
            match_run_id=run.id,
            santa_id=santa,
            recipient_id=recipient,
            created_at=run.created_at,
        )
        for santa, recipient in pairs.items()
    )
    session.flush()


def match(session: Session, exchange: Exchange, now: datetime) -> Outcome:
    """Match everyone who is ready. Anything but "matched" leaves every membership as it was."""
    # Nobody can shorten their wishlist between being counted as ready and being matched.
    taking_part = select(Member.user_id).where(Member.exchange_id == exchange.id, Member.status == "active")
    session.execute(
        select(Wishlist.user_id)
        .where(Wishlist.user_id.in_(taking_part))
        .order_by(Wishlist.user_id)
        .with_for_update(read=True)
    )
    everyone = participants(session, exchange)
    ready = [p for p in everyone if not p.needs]
    if len(ready) < exchange.min_participants:
        return "too_few"
    pairs = make_ring([p.member.id for p in ready], blocked_pairs(session, (p.member for p in ready)))
    if pairs is None:
        if _first_failure(session, exchange) is None:
            _record(session, exchange, "initial", now, ok=False)
        return "impossible"

    run = _record(session, exchange, "initial", now, ok=True)
    unready = [p for p in everyone if p.needs]
    for person in unready:
        person.member.status, person.member.ended_at = "removed", now
        person.member.max_total_paise = None
    for person in ready:
        if person.address:
            session.add(_seal_copy(person.member, person.address, now))
    _assign(session, run, pairs)
    if exchange.dispatch_deadline < now + TIME_TO_SEND:  # matched late, so nobody loses time to send
        delay = now + TIME_TO_SEND - exchange.dispatch_deadline
        exchange.dispatch_deadline += delay
        exchange.delivery_deadline += delay
    exchange.status = "matched"
    session.flush()
    notifications.notify(session, [p.member.user_id for p in unready], "removed", exchange.id)
    notifications.notify(session, [p.member.user_id for p in ready], "matched", exchange.id)
    return "matched"


def _first_failure(session: Session, exchange: Exchange) -> datetime | None:
    return session.scalar(
        select(func.min(MatchRun.created_at)).where(
            MatchRun.exchange_id == exchange.id, MatchRun.kind == "initial", MatchRun.status == "failed"
        )
    )


def should_give_up(session: Session, exchange: Exchange, now: datetime) -> bool:
    first = _first_failure(session, exchange)
    return first is not None and now >= first + GIVE_UP_AFTER


def _seal_copy(member: Member, address: Address, now: datetime) -> DeliveryAddress:
    cipher = get_address_cipher()
    private = cipher.decrypt(
        Sealed(address.key_version, address.nonce, address.ciphertext), address.id, address.user_id
    )
    sealed = cipher.encrypt(private, member.id, member.user_id)
    return DeliveryAddress(
        member_id=member.id,
        key_version=sealed.key_version,
        ciphertext=sealed.ciphertext,
        nonce=sealed.nonce,
        pin_code=address.pin_code,
        city=address.city,
        state_code=address.state_code,
        created_at=now,
    )


# ── Changing matches ──


def sent_assignments(session: Session, exchange_id: UUID) -> set[UUID]:
    """Gifts already in the post. Their matches can no longer change."""
    return set(
        session.scalars(
            select(Shipment.assignment_id)
            .join(Assignment, Assignment.id == Shipment.assignment_id)
            .where(Assignment.exchange_id == exchange_id)
        )
    )


def _current(session: Session, exchange_id: UUID, kind: AssignmentKind = "primary") -> dict[UUID, Assignment]:
    """Matches that can still change, by Santa."""
    rows = session.scalars(
        select(Assignment)
        .where(Assignment.exchange_id == exchange_id, Assignment.status == "active", Assignment.kind == kind)
        .execution_options(populate_existing=True)
    )
    sent = sent_assignments(session, exchange_id)
    return {row.santa_id: row for row in rows if row.id not in sent}


def _supersede(session: Session, assignments: Iterable[Assignment], now: datetime) -> None:
    for assignment in assignments:
        assignment.status, assignment.ended_at = "superseded", now
    session.flush()


def _replace(session: Session, run: MatchRun, pairs: dict[UUID, UUID], members: dict[UUID, Member]) -> None:
    """Move from the current matches to these, touching only the ones that differ."""
    current = _current(session, run.exchange_id)
    _supersede(
        session, [a for santa, a in current.items() if pairs.get(santa) != a.recipient_id], run.created_at
    )
    changed = {
        santa: recipient
        for santa, recipient in pairs.items()
        if santa not in current or current[santa].recipient_id != recipient
    }
    _assign(session, run, changed)
    santas = [members[santa].user_id for santa in changed]
    notifications.notify(session, santas, "new_recipient", run.exchange_id, str(run.id))


def repair(session: Session, exchange: Exchange, now: datetime) -> bool:
    """Close any gap left by a withdrawal or a block. False if too few people are left to exchange gifts.

    Gifts already sent stay as they are. Anyone who then has no Santa is for the backup volunteers.
    """
    members = {p.member.id: p.member for p in participants(session, exchange)}
    current = _current(session, exchange.id)
    blocked = blocked_pairs(session, members.values())
    ended = [
        a
        for a in _current(session, exchange.id, "backup").values()
        if a.santa_id not in members
        or a.recipient_id not in members
        or frozenset((a.santa_id, a.recipient_id)) in blocked
    ]
    _supersede(session, ended, now)
    sent = sent_assignments(session, exchange.id)
    if len(members) < 2:
        _supersede(session, current.values(), now)
        return bool(sent)
    finished = list(
        session.scalars(
            select(Assignment).where(
                Assignment.exchange_id == exchange.id,
                Assignment.kind == "primary",
                Assignment.id.in_(sent) | (Assignment.status == "defaulted"),
            )
        )
    )
    covered = set(
        session.scalars(
            select(Assignment.recipient_id).where(
                Assignment.exchange_id == exchange.id,
                Assignment.status == "active",
                Assignment.id.in_(sent) | (Assignment.kind == "backup"),
            )
        )
    )
    # Once a gift has been given up on, its recipient is looked after by volunteers.
    covered |= {a.recipient_id for a in finished}
    givers = members.keys() - {a.santa_id for a in finished}
    pairs = {santa: a.recipient_id for santa, a in current.items()}
    mended = mend(pairs, givers, blocked, receivers=members.keys() - covered)
    if mended is None:
        # Keep every match between people who are still here, even if one has blocked the other.
        _supersede(
            session,
            [a for a in current.values() if a.santa_id not in members or a.recipient_id not in members],
            now,
        )
        _record(session, exchange, "repair", now, ok=False)
    elif mended != pairs:
        _replace(session, _record(session, exchange, "repair", now, ok=True), mended, members)
        idle = [members[m].user_id for m in pairs if m in members and m not in mended]
        notifications.notify(session, idle, "nobody_left", exchange.id)
    return True


def assign_backup(
    session: Session, exchange: Exchange, santa: UUID, recipient: UUID, now: datetime
) -> Assignment:
    run = _record(session, exchange, "backup", now, ok=True)
    assignment = Assignment(
        id=uuid4(), exchange_id=exchange.id, match_run_id=run.id, santa_id=santa, recipient_id=recipient,
        kind="backup", created_at=now,
    )  # fmt: skip
    session.add(assignment)
    session.flush()
    return assignment


def active_assignment(session: Session, member_id: UUID, kind: AssignmentKind) -> Assignment | None:
    """The gift this member is giving. One that was lost on the way still counts as theirs."""
    return session.scalar(
        select(Assignment)
        .where(
            Assignment.santa_id == member_id,
            Assignment.status.in_(["active", "lost"]),
            Assignment.kind == kind,
        )
        .order_by(Assignment.status)
        .limit(1)
    )


def send_by(exchange: Exchange, assignment: Assignment) -> datetime:
    return assignment.created_at + BACKUP_TIME if assignment.kind == "backup" else exchange.dispatch_deadline


def withdraw(session: Session, exchange: Exchange, member: Member, now: datetime) -> bool:
    """The membership has just ended. Returns what `repair` does."""
    session.flush()
    session.execute(delete(DeliveryAddress).where(DeliveryAddress.member_id == member.id))
    return repair(session, exchange, now)


def erase_addresses(
    session: Session, *, exchange_id: UUID | None = None, user_id: UUID | None = None
) -> None:
    """Forget delivery addresses that are no longer needed, for an exchange or a person."""
    theirs = Member.exchange_id == exchange_id if exchange_id else Member.user_id == user_id
    session.execute(
        delete(DeliveryAddress).where(DeliveryAddress.member_id.in_(select(Member.id).where(theirs)))
    )


def separate(session: Session, a: UUID, b: UUID) -> None:
    """After a block: part these two wherever one gives to the other. Says nothing about whether it did."""
    mine, theirs = aliased(Member), aliased(Member)
    shared = session.scalars(
        select(Exchange.id)
        .join(mine, mine.exchange_id == Exchange.id)
        .join(theirs, theirs.exchange_id == Exchange.id)
        .where(mine.user_id == a, theirs.user_id == b, mine.status == "active", theirs.status == "active")
        .where(Exchange.status.in_(["review", "matched"]))  # one in review may be matching right now
        .order_by(Exchange.id)
    )
    for exchange_id in list(shared):
        exchange = session.scalar(
            select(Exchange)
            .where(Exchange.id == exchange_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        if exchange and exchange.status == "matched":
            now = session.execute(select(func.clock_timestamp())).scalar_one()
            repair(session, exchange, now)


def rematch(session: Session, exchange: Exchange, admin: UUID, reason: str, now: datetime) -> None:
    """An administrator starts over with the people still taking part."""
    if session.scalar(select(exists().where(Assignment.exchange_id == exchange.id, _STARTED))):
        raise AppError(409, "gifts_sent", "Gifts are already on their way, so nobody can be rematched.")
    members = {p.member.id: p.member for p in participants(session, exchange)}
    pairs = make_ring(list(members), blocked_pairs(session, members.values())) if len(members) >= 3 else None
    if pairs is None:
        raise AppError(409, "no_match", "These people can't all be matched. Nothing has changed.")
    run = _record(session, exchange, "admin_rematch", now, ok=True, admin=admin, reason=reason)
    _replace(session, run, pairs, members)


# ── What a member sees ──


def has_santa(session: Session, user_id: UUID) -> bool:
    return bool(
        session.scalar(
            select(
                exists().where(
                    Assignment.status == "active",
                    Assignment.recipient_id == Member.id,
                    Member.user_id == user_id,
                )
            )
        )
    )


def parcel_state(
    session: Session, member: Member, kind: AssignmentKind
) -> Literal["none", "unopened", "opened", "sent"]:
    assignment = active_assignment(session, member.id, kind)
    if assignment is None:
        return "none"
    if session.get(Shipment, assignment.id):
        return "sent"
    return "opened" if assignment.opened_at else "unopened"


def own_destination(
    session: Session, exchange: Exchange, member: Member
) -> tuple[OwnDestination | None, list[Need]]:
    """Where this member's own gift goes, and what they still need before matching."""
    if exchange.status not in ("open", "voting", "review"):
        kept = session.get(DeliveryAddress, member.id)
        return (OwnDestination.model_validate(kept, from_attributes=True) if kept else None), []
    [person] = participants(session, exchange, member.user_id)
    address = person.address
    return (OwnDestination.model_validate(address, from_attributes=True) if address else None), person.needs


def read_assignment(
    session: Session, exchange: Exchange, member: Member, kind: AssignmentKind
) -> AssignmentOut:
    assignment = active_assignment(session, member.id, kind)
    row = None
    if assignment:
        row = session.execute(
            select(Member, UserProfile, DeliveryAddress)
            .join(UserProfile, UserProfile.user_id == Member.user_id)
            .outerjoin(DeliveryAddress, DeliveryAddress.member_id == Member.id)
            .where(Member.id == assignment.recipient_id)
        ).first()
    if assignment is None or row is None:
        raise AppError(404, "not_matched", "You don't have anyone to send to yet.")
    recipient, profile, address = row
    home = session.get(DeliveryAddress, member.id)
    shipment = session.get(Shipment, assignment.id)
    return AssignmentOut(
        opened=assignment.opened_at is not None,
        recipient=Recipient.model_validate(profile, from_attributes=True),
        destination=Destination.model_validate(address, from_attributes=True) if address else None,
        send_by=send_by(exchange, assignment),
        shipment=ShipmentOut.model_validate(shipment, from_attributes=True) if shipment else None,
        postage=postage_between(home.state_code if home else None, address.state_code if address else None),
        wishlist=wishlists.read(session, recipient.user_id),
    )


def open_parcel(session: Session, member: Member, kind: AssignmentKind) -> None:
    session.execute(
        update(Assignment)
        .where(
            Assignment.santa_id == member.id,
            Assignment.status == "active",
            Assignment.kind == kind,
            Assignment.opened_at.is_(None),
        )
        .values(opened_at=func.clock_timestamp())
    )
