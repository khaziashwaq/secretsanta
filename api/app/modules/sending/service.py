"""From a matched exchange to a finished one: posting, receiving, problems and backup Santas.

Functions that take an exchange expect its row to be locked by the caller, who also commits.
"""

import secrets
from datetime import datetime, timedelta
from typing import Literal
from uuid import UUID

from sqlalchemy import exists, select, update
from sqlalchemy.orm import Session

from app.core.crypto import Sealed, get_address_cipher
from app.core.errors import AppError
from app.modules.admin.models import AuditLog
from app.modules.boxes import service as boxes
from app.modules.exchanges.models import Exchange, Member
from app.modules.matching import service as matching
from app.modules.matching.models import Assignment, DeliveryAddress
from app.modules.matching.schemas import AssignmentKind
from app.modules.notifications import service as notifications
from app.modules.sending.models import Problem, Shipment
from app.modules.sending.schemas import FullAddress, Incoming, ProblemIn, SentIn

GRACE = timedelta(days=3)  # after the send-by date, before a backup takes over
REMIND = timedelta(days=2)
WAIT_FOR_RECEIPT = timedelta(days=14)


def _mine(session: Session, member: Member, kind: AssignmentKind) -> Assignment:
    assignment = matching.active_assignment(session, member.id, kind)
    if assignment is None:
        raise AppError(404, "not_matched", "You don't have anyone to send to yet.")
    return assignment


def open_address(session: Session, exchange: Exchange, member: Member, kind: AssignmentKind) -> FullAddress:
    """The recipient's full address, for their Santa only. Every opening is recorded."""
    assignment = _mine(session, member, kind)
    row = session.get(DeliveryAddress, assignment.recipient_id)
    if exchange.status != "matched" or row is None:
        raise AppError(409, "too_late", "This exchange is over, so the address has been erased.")
    owner = session.get_one(Member, assignment.recipient_id).user_id
    private = get_address_cipher().decrypt(
        Sealed(row.key_version, row.nonce, row.ciphertext), row.member_id, owner
    )
    session.add(AuditLog(actor_id=member.user_id, action="address_opened", subject_id=assignment.id))
    return FullAddress.model_validate(
        {**private, "city": row.city, "state_code": row.state_code, "pin_code": row.pin_code}
    )


def mark_sent(
    session: Session, exchange: Exchange, member: Member, kind: AssignmentKind, data: SentIn, now: datetime
) -> None:
    """Record that the gift is in the post. Doing it again corrects the details."""
    if exchange.status != "matched":
        raise AppError(409, "too_late", "This exchange is already over.")
    assignment = _mine(session, member, kind)
    shipment = session.get(Shipment, assignment.id)
    if shipment:
        shipment.carrier, shipment.tracking_number = data.carrier, data.tracking_number
        return
    session.add(
        Shipment(
            assignment_id=assignment.id, carrier=data.carrier, tracking_number=data.tracking_number,
            sent_at=now
        )
    )  # fmt: skip
    recipient = session.get_one(Member, assignment.recipient_id)
    notifications.notify(session, [recipient.user_id], "gift_sent", exchange.id, str(assignment.id))


def _coming(session: Session, member: Member) -> tuple[Assignment, Shipment | None] | None:
    row = session.execute(
        select(Assignment, Shipment)
        .outerjoin(Shipment, Shipment.assignment_id == Assignment.id)
        .where(Assignment.recipient_id == member.id, Assignment.status == "active")
    ).first()
    return (row[0], row[1]) if row else None


def _open_problem(session: Session, member_id: UUID) -> Problem | None:
    return session.scalar(
        select(Problem).where(Problem.member_id == member_id, Problem.resolved_at.is_(None))
    )


def incoming(session: Session, exchange: Exchange, member: Member, now: datetime) -> Incoming | None:
    """What members may know about their own gift: nothing that points to who, or where from."""
    if exchange.status not in ("matched", "completed"):
        return None
    found = _coming(session, member)
    shipment = found[1] if found else None
    state: Literal["waiting", "sent", "received"] = "waiting"
    if shipment:
        state = "received" if shipment.received_at else "sent"
    return Incoming(
        state=state,
        sent_at=shipment.sent_at if shipment else None,
        may_report_missing=state == "sent"
        and exchange.status == "matched"
        and now >= exchange.delivery_deadline,
        problem_open=_open_problem(session, member.id) is not None,
    )


def mark_received(
    session: Session, exchange: Exchange, member: Member, thank_you: str, now: datetime
) -> None:
    found = _coming(session, member)
    if found is None or found[1] is None:
        raise AppError(409, "not_sent", "Your sender hasn't told us they've posted your box yet.")
    assignment, shipment = found[0], found[1]
    if shipment.received_at:
        return
    shipment.received_at, shipment.thank_you = now, thank_you
    problem = _open_problem(session, member.id)
    if problem and problem.kind in ("missing", "no_santa"):
        problem.resolved_at, problem.resolution = now, "The box arrived."
    santa = session.get_one(Member, assignment.santa_id)
    notifications.notify(session, [santa.user_id], "gift_received", exchange.id, str(assignment.id))
    session.flush()
    if exchange.status == "matched":
        _finish_if_done(session, exchange, now)


def report_problem(
    session: Session, exchange: Exchange, member: Member, data: ProblemIn, now: datetime
) -> None:
    status = incoming(session, exchange, member, now)
    if status is None or status.state == "waiting":
        raise AppError(409, "not_sent", "Your sender hasn't told us they've posted your box yet.")
    if data.kind == "missing" and not status.may_report_missing:
        raise AppError(409, "too_early", "Please wait until the date boxes should arrive by.")
    if status.problem_open:
        raise AppError(409, "already_reported", "We're already looking into a problem with your box.")
    session.add(Problem(member_id=member.id, kind=data.kind, details=data.details, created_at=now))


# ── Backup Santas ──


def find_backups(session: Session, exchange: Exchange, now: datetime) -> None:
    """Give everyone who has lost their Santa a volunteer. If none is free, an admin is asked to help."""
    session.flush()
    active = {
        m.id: m
        for m in session.scalars(
            select(Member).where(Member.exchange_id == exchange.id, Member.status == "active")
        )
    }
    assignments = list(session.scalars(select(Assignment).where(Assignment.exchange_id == exchange.id)))
    covered = {a.recipient_id for a in assignments if a.status == "active"}
    let_down = {a.santa_id for a in assignments if a.status == "defaulted"}
    busy = {a.santa_id for a in assignments if a.status == "active" and a.kind == "backup"}
    # Someone who didn't send a gift themselves isn't given a volunteer's.
    waiting = [m for m in active.values() if m.id not in covered and m.id not in let_down]
    if not waiting:
        return
    blocked = matching.blocked_pairs(session, active.values())
    helpers = [m for m in active.values() if m.backup_volunteer and m.id not in let_down and m.id not in busy]
    secrets.SystemRandom().shuffle(helpers)
    for member in waiting:
        helper = next(
            (h for h in helpers if h.id != member.id and frozenset((h.id, member.id)) not in blocked), None
        )
        if helper is None:
            seen = session.scalar(
                select(exists().where(Problem.member_id == member.id, Problem.kind == "no_santa"))
            )
            if not seen and _open_problem(session, member.id) is None:
                session.add(Problem(member_id=member.id, kind="no_santa", created_at=now))
                notifications.notify(session, [member.user_id], "gift_delayed", exchange.id)
            continue
        helpers.remove(helper)
        assignment = matching.assign_backup(session, exchange, helper.id, member.id, now)
        problem = _open_problem(session, member.id)
        if problem and problem.kind == "no_santa":
            problem.resolved_at, problem.resolution = now, "A backup sender took over."
        notifications.notify(session, [helper.user_id], "backup", exchange.id, str(assignment.id))
        notifications.notify(session, [member.user_id], "gift_delayed", exchange.id)
    session.flush()


def follow_up(session: Session, exchange: Exchange, now: datetime) -> bool:
    """Run by the scheduler on every matched exchange. True if it finished."""
    sent = matching.sent_assignments(session, exchange.id)
    users: dict[UUID, UUID] = {
        m.id: m.user_id for m in session.scalars(select(Member).where(Member.exchange_id == exchange.id))
    }
    active = session.scalars(
        select(Assignment).where(Assignment.exchange_id == exchange.id, Assignment.status == "active")
    )
    for assignment in list(active):
        if assignment.id in sent:
            continue
        deadline = matching.send_by(exchange, assignment)
        if now >= deadline + GRACE:
            assignment.status, assignment.ended_at = "defaulted", now
            notifications.notify(
                session, [users[assignment.santa_id]], "missed", exchange.id, str(assignment.id)
            )
        elif now >= deadline - REMIND:
            notifications.notify(
                session, [users[assignment.santa_id]], "send_reminder", exchange.id, str(assignment.id)
            )
    find_backups(session, exchange, now)
    if now >= exchange.delivery_deadline + WAIT_FOR_RECEIPT:
        _finish(session, exchange)
    else:
        _finish_if_done(session, exchange, now)
    return exchange.status == "completed"


def _finish_if_done(session: Session, exchange: Exchange, now: datetime) -> None:
    session.flush()
    received = (
        select(Shipment.assignment_id)
        .join(Assignment, Assignment.id == Shipment.assignment_id)
        .where(
            Assignment.recipient_id == Member.id,
            Assignment.status == "active",
            Shipment.received_at.is_not(None),
        )
    )
    unfinished = session.scalar(
        select(
            exists().where(
                Member.exchange_id == exchange.id,
                Member.status == "active",
                ~received.exists()
                | exists().where(Problem.member_id == Member.id, Problem.resolved_at.is_(None)),
            )
        )
    )
    # Nobody may be left holding a gift that hasn't been posted, either.
    sent = matching.sent_assignments(session, exchange.id)
    unsent = session.scalars(
        select(Assignment.id).where(Assignment.exchange_id == exchange.id, Assignment.status == "active")
    )
    if not unfinished and all(a in sent for a in unsent):
        _finish(session, exchange)


def _finish(session: Session, exchange: Exchange) -> None:
    exchange.status = "completed"
    boxes.settle(session, exchange.id)
    matching.erase_addresses(session, exchange_id=exchange.id)


def replace_lost_gift(session: Session, exchange: Exchange, member: Member, now: datetime) -> None:
    """An administrator has decided that this member's gift won't arrive."""
    found = _coming(session, member)
    if found:
        found[0].status, found[0].ended_at = "lost", now
    find_backups(session, exchange, now)


def erase(session: Session, user_id: UUID) -> None:
    """Forget what a member wrote. The Santa keeps the fact that the gift arrived."""
    theirs = select(Member.id).where(Member.user_id == user_id)
    session.execute(update(Problem).where(Problem.member_id.in_(theirs)).values(details=""))
    session.execute(
        update(Shipment)
        .where(Shipment.assignment_id.in_(select(Assignment.id).where(Assignment.recipient_id.in_(theirs))))
        .values(thank_you="")
    )
    session.execute(
        update(Shipment)
        .where(Shipment.assignment_id.in_(select(Assignment.id).where(Assignment.santa_id.in_(theirs))))
        .values(tracking_number=None)
    )
