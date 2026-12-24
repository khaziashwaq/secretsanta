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
from app.modules.matching.schemas import AssignmentOut, Destination, Need, OwnDestination, Recipient
from app.modules.notifications import service as notifications
from app.modules.trust.models import UserBlock
from app.modules.users.models import Address, UserProfile
from app.modules.wishlists import service as wishlists
from app.modules.wishlists.models import Wishlist, WishlistItem

log = logging.getLogger("app.matching")

GIVE_UP_AFTER = timedelta(hours=24)
TIME_TO_SEND = timedelta(days=3)
REMIND_BEFORE = (timedelta(hours=12), timedelta(hours=48))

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


def _blocked_pairs(session: Session, members: Iterable[Member]) -> set[frozenset[UUID]]:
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
    pairs = make_ring([p.member.id for p in ready], _blocked_pairs(session, (p.member for p in ready)))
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


def _current(session: Session, exchange_id: UUID) -> dict[UUID, Assignment]:
    rows = session.scalars(
        select(Assignment)
        .where(Assignment.exchange_id == exchange_id, Assignment.status == "active")
        .execution_options(populate_existing=True)
    )
    return {row.santa_id: row for row in rows}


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
    """Close any gap left by a withdrawal or a block. False if too few people are left to exchange gifts."""
    members = {p.member.id: p.member for p in participants(session, exchange)}
    current = _current(session, exchange.id)
    if len(members) < 2:
        _supersede(session, current.values(), now)
        return False
    pairs = {santa: a.recipient_id for santa, a in current.items()}
    mended = mend(pairs, members.keys(), _blocked_pairs(session, members.values()))
    if mended is None:
        # Keep every match between people who are still here, and leave the gap for an administrator.
        _supersede(
            session,
            [a for a in current.values() if a.santa_id not in members or a.recipient_id not in members],
            now,
        )
        _record(session, exchange, "repair", now, ok=False)
    elif mended != pairs:
        _replace(session, _record(session, exchange, "repair", now, ok=True), mended, members)
    return True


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
    members = {p.member.id: p.member for p in participants(session, exchange)}
    pairs = make_ring(list(members), _blocked_pairs(session, members.values())) if len(members) >= 3 else None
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


def parcel_state(session: Session, member: Member) -> Literal["none", "unopened", "opened"]:
    row = session.execute(
        select(Assignment.opened_at).where(Assignment.santa_id == member.id, Assignment.status == "active")
    ).first()
    return "none" if row is None else "opened" if row.opened_at else "unopened"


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


def read_assignment(session: Session, member: Member) -> AssignmentOut:
    row = session.execute(
        select(Assignment, Member, DeliveryAddress, UserProfile)
        .join(Member, Member.id == Assignment.recipient_id)
        .join(DeliveryAddress, DeliveryAddress.member_id == Member.id)
        .join(UserProfile, UserProfile.user_id == Member.user_id)
        .where(Assignment.santa_id == member.id, Assignment.status == "active")
    ).first()
    if row is None:
        raise AppError(404, "not_matched", "You don't have anyone to send to yet.")
    assignment, recipient, address, profile = row
    return AssignmentOut(
        opened=assignment.opened_at is not None,
        recipient=Recipient.model_validate(profile, from_attributes=True),
        destination=Destination.model_validate(address, from_attributes=True),
        wishlist=wishlists.read(session, recipient.user_id),
    )


def open_parcel(session: Session, member: Member) -> AssignmentOut:
    session.execute(
        update(Assignment)
        .where(
            Assignment.santa_id == member.id, Assignment.status == "active", Assignment.opened_at.is_(None)
        )
        .values(opened_at=func.clock_timestamp())
    )
    session.commit()
    session.expire_all()
    return read_assignment(session, session.get_one(Member, member.id))
