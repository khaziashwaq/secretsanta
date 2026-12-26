"""Reports from members, and what administrators see and do. Every action needs a reason and is recorded."""

from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import AppError, not_found
from app.modules.admin.models import AuditLog, Report
from app.modules.admin.schemas import (
    AuditRow,
    BoxToCheck,
    ExchangeRow,
    Overview,
    ProblemOut,
    ReportIn,
    ReportOut,
    ResolveProblem,
    ResolveReport,
)
from app.modules.auth import repository as accounts
from app.modules.auth.models import User
from app.modules.boxes import service as boxes
from app.modules.boxes.models import Box
from app.modules.boxes.schemas import ReviewBox
from app.modules.exchanges import service as exchanges
from app.modules.exchanges.models import Exchange, Member
from app.modules.matching.models import Assignment, MatchRun
from app.modules.notifications import service as notifications
from app.modules.notifications.models import Notification
from app.modules.sending import service as sending
from app.modules.sending.models import Problem, Shipment
from app.modules.users.models import UserProfile
from app.modules.users.schemas import Person


def report(session: Session, reporter: User, data: ReportIn) -> None:
    person = exchange = None
    if data.username and not data.exchange_slug:
        person = session.scalar(
            select(UserProfile.user_id).where(UserProfile.username == data.username.lower())
        )
    elif data.exchange_slug and not data.username:
        exchange = session.scalar(select(Exchange.id).where(Exchange.slug == data.exchange_slug))
    if person is None and exchange is None:
        raise not_found("We couldn't find what you're reporting.")
    session.add(
        Report(reporter_id=reporter.id, subject_user_id=person, exchange_id=exchange, details=data.details)
    )
    session.commit()


def _people(session: Session, ids: set[UUID | None]) -> dict[UUID | None, Person]:
    rows = session.scalars(select(UserProfile).where(UserProfile.user_id.in_([i for i in ids if i])))
    return {row.user_id: Person.model_validate(row, from_attributes=True) for row in rows}


def overview(session: Session) -> Overview:
    def count(query: object) -> int:
        return session.scalar(select(func.count()).select_from(query)) or 0  # type: ignore[arg-type]

    active = select(User.id).where(User.status == "active", User.email_verified_at.is_not(None))
    reports = session.execute(
        select(Report, Exchange)
        .outerjoin(Exchange, Exchange.id == Report.exchange_id)
        .where(Report.resolved_at.is_(None))
        .order_by(Report.created_at)
        .limit(50)
    ).all()
    problems = session.execute(
        select(Problem, Exchange, Member.user_id)
        .join(Member, Member.id == Problem.member_id)
        .join(Exchange, Exchange.id == Member.exchange_id)
        .where(Problem.resolved_at.is_(None))
        .order_by(Problem.created_at)
        .limit(50)
    ).all()
    audit = session.scalars(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(30)).all()
    packed = boxes.waiting_for_review(session)
    people = _people(
        session,
        {user for _, _, user in packed}
        | {r.reporter_id for r, _ in reports}
        | {r.subject_user_id for r, _ in reports}
        | {user for _, _, user in problems}
        | {a.actor_id for a in audit},
    )
    return Overview(
        members=count(active.subquery()),
        new_members_this_week=count(
            active.where(User.created_at > func.now() - func.make_interval(0, 0, 1)).subquery()
        ),
        gifts_sent=count(Shipment),
        gifts_received=count(select(Shipment).where(Shipment.received_at.is_not(None)).subquery()),
        emails_waiting=count(
            select(Notification.id).where(Notification.email_status == "pending").subquery()
        ),
        emails_failed=count(select(Notification.id).where(Notification.email_status == "failed").subquery()),
        reports=[
            ReportOut(
                id=r.id,
                reporter=people.get(r.reporter_id),
                person=people.get(r.subject_user_id),
                exchange_name=e.name if e else None,
                exchange_slug=e.slug if e else None,
                details=r.details,
                created_at=r.created_at,
            )
            for r, e in reports
        ],
        problems=[
            ProblemOut.model_validate(
                {
                    "id": p.id,
                    "kind": p.kind,
                    "person": people.get(user),
                    "exchange_name": e.name,
                    "exchange_slug": e.slug,
                    "details": p.details,
                    "created_at": p.created_at,
                }
            )
            for p, e, user in problems
        ],
        boxes=[
            BoxToCheck.model_validate(
                {
                    "id": b.id,
                    "person": people.get(user),
                    "exchange_name": e.name,
                    "exchange_slug": e.slug,
                    "city": b.city,
                    "state_code": b.state_code,
                    "clue": b.clue,
                    "is_public": b.is_public,
                    "can_send_back": e.status in exchanges.BEFORE_MATCHING,
                    "packed_at": b.packed_at,
                }
            )
            for b, e, user in packed
        ],
        exchanges=_exchanges(session),
        audit=[
            AuditRow(
                who=people[a.actor_id].display_name if a.actor_id in people else "Someone who has left",
                action=a.action,
                reason=a.reason,
                created_at=a.created_at,
            )
            for a in audit
        ],
    )


def _exchanges(session: Session) -> list[ExchangeRow]:
    def total(query: object) -> object:
        return query.scalar_subquery()  # type: ignore[attr-defined]

    gifts = (
        select(func.count())
        .select_from(Shipment)
        .join(Assignment, Assignment.id == Shipment.assignment_id)
        .where(Assignment.exchange_id == Exchange.id)
        .correlate(Exchange)
    )
    rows = session.execute(
        select(
            Exchange,
            total(
                select(func.count())
                .select_from(Member)
                .where(Member.exchange_id == Exchange.id, Member.status == "active")
                .correlate(Exchange)
            ),
            total(gifts),
            total(gifts.where(Shipment.received_at.is_not(None))),
            total(
                select(func.count())
                .select_from(MatchRun)
                .where(MatchRun.exchange_id == Exchange.id, MatchRun.status == "failed")
                .correlate(Exchange)
            ),
        )  # type: ignore[call-overload]
        .where(Exchange.status.not_in(["completed", "cancelled"]))
        .order_by(Exchange.matching_at)
        .limit(100)
    )
    return [
        ExchangeRow(
            name=e.name,
            slug=e.slug,
            status=e.status,
            is_private=e.visibility == "private",
            people=people,
            gifts_sent=sent,
            gifts_received=received,
            failed_matches=failed,
        )
        for e, people, sent, received, failed in rows
    ]


def _record(session: Session, admin: User, action: str, subject: UUID, reason: str) -> None:
    session.add(AuditLog(actor_id=admin.id, action=action, subject_id=subject, reason=reason))


def resolve_report(session: Session, admin: User, report_id: UUID, data: ResolveReport) -> None:
    row = session.get(Report, report_id)
    if row is None or row.resolved_at:
        raise not_found("That report has already been dealt with.")
    # People and exchanges are locked before the report, in the order used everywhere else.
    if data.action == "suspend_person":
        user = accounts.lock_user(session, row.subject_user_id) if row.subject_user_id else None
        if user is None or user.role == "admin":
            raise AppError(422, "invalid_input", "There's no member here to suspend.")
        if user.status == "active":
            exchanges.leave_all(session, user.id, "account suspended")
            now = session.execute(select(func.clock_timestamp())).scalar_one()
            accounts.revoke_all(session, user.id, now)
            user.status = "suspended"
            user.token_version += 1
            _record(session, admin, "suspended", user.id, data.reason)
    elif data.action == "cancel_exchange":
        if row.exchange_id is None:
            raise AppError(422, "invalid_input", "This report isn't about an exchange.")
        exchanges.cancel_by_admin(session, row.exchange_id)
        _record(session, admin, "cancelled_exchange", row.exchange_id, data.reason)
    row.resolution, row.resolved_at = data.reason, func.now()
    _record(session, admin, "closed_report", row.id, data.reason)
    session.commit()


def resolve_problem(session: Session, admin: User, problem_id: UUID, data: ResolveProblem) -> None:
    found = session.execute(
        select(Member.exchange_id)
        .join(Problem, Problem.member_id == Member.id)
        .where(Problem.id == problem_id)
    ).scalar()
    exchange = (
        session.scalar(select(Exchange).where(Exchange.id == found).with_for_update()) if found else None
    )
    problem = session.get(Problem, problem_id, populate_existing=True)
    if exchange is None or problem is None or problem.resolved_at:
        raise not_found("That problem has already been dealt with.")
    now = session.execute(select(func.clock_timestamp())).scalar_one()
    problem.resolution, problem.resolved_at = data.reason, now
    session.flush()
    if data.action == "find_backup":
        if exchange.status != "matched":
            raise AppError(409, "too_late", "This exchange is over, so nobody can send another gift.")
        sending.replace_lost_gift(session, exchange, session.get_one(Member, problem.member_id), now)
    _record(session, admin, "closed_problem", problem.id, data.reason)
    session.commit()


def review_box(session: Session, admin: User, box_id: UUID, data: ReviewBox) -> None:
    """Every photo is looked at before it can go on the wall. One that isn't a real box goes back."""
    found = session.scalar(
        select(Member.exchange_id).join(Box, Box.member_id == Member.id).where(Box.id == box_id)
    )
    exchange = (
        session.scalar(select(Exchange).where(Exchange.id == found).with_for_update()) if found else None
    )
    box = session.get(Box, box_id, populate_existing=True)
    if exchange is None or box is None:
        raise not_found("That box isn't there any more.")
    if data.action == "send_back":
        now = session.execute(select(func.clock_timestamp())).scalar_one()
        if exchange.status not in exchanges.BEFORE_MATCHING or now >= exchange.matching_at:
            raise AppError(409, "too_late", "People have been matched, so this box can't be sent back.")
        packer = session.get_one(Member, box.member_id)
        boxes.unpack(session, packer.id)
        notifications.notify(session, [packer.user_id], "box_returned", exchange.id, str(box_id))
    else:
        box.review = "approved" if data.action == "approve" else "declined"
    _record(session, admin, f"box_{data.action}", box_id, "")
    session.commit()
