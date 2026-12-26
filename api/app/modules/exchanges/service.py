"""Creating, joining, voting and leaving.

Every change locks the exchange row first and then reads the database clock. A request that waited
behind another therefore sees that one's result, and is judged by the time it was actually handled.
Locks are always taken in the order person, exchange.
"""

import base64
import hashlib
import hmac
import logging
import re
import secrets
from datetime import datetime, timedelta
from uuid import UUID

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AppError, not_found
from app.modules.auth.models import User
from app.modules.boxes import photos
from app.modules.boxes import service as boxes
from app.modules.boxes.schemas import BoxIn
from app.modules.exchanges import queries
from app.modules.exchanges.models import BudgetOption, BudgetVote, Exchange, Member
from app.modules.exchanges.rules import winning_amount
from app.modules.exchanges.schemas import (
    Budgeting,
    Dates,
    ExchangeCard,
    ExchangeCreate,
    ExchangeDetail,
    ExchangeUpdate,
    JoinBlock,
    MatchStatus,
    MemberOut,
    Result,
    Viewer,
)
from app.modules.matching import service as matching
from app.modules.matching.schemas import AssignmentKind, AssignmentOut
from app.modules.notifications import service as notifications
from app.modules.notifications.messages import Kind
from app.modules.sending import record
from app.modules.sending import service as sending
from app.modules.sending.schemas import FullAddress, ProblemIn, SentIn
from app.modules.shipping.tariff import estimate_postage
from app.modules.users import service as users
from app.modules.users.models import UserProfile

log = logging.getLogger("app.exchanges")

BEFORE_MATCHING = ("open", "voting", "review")
MAX_RUNNING = 10


# ── Finding, access and time ──


def _clock(session: Session) -> datetime:
    """The time now, not when the transaction began, which is what plain now() gives."""
    moment: datetime = session.execute(select(func.clock_timestamp())).scalar_one()
    return moment


def _missing() -> AppError:
    return not_found("We couldn't find that exchange. If you have an invitation, check the whole link.")


def invite_token(exchange: Exchange) -> str:
    """Derived, so it never has to be stored. Raising invite_version cancels old links."""
    key = get_settings().jwt_secret.get_secret_value().encode()
    message = f"exchange-invite:{exchange.id}:{exchange.invite_version}".encode()
    return base64.urlsafe_b64encode(hmac.digest(key, message, hashlib.sha256)[:18]).decode()


def _may_see(session: Session, exchange: Exchange, user_id: UUID | None, invite: str | None) -> bool:
    if exchange.visibility == "public":
        return True
    if invite and hmac.compare_digest(invite.encode(), invite_token(exchange).encode()):
        return True
    if user_id is None:
        return False
    member = queries.membership(session, exchange.id, user_id)
    return exchange.creator_id == user_id or (member is not None and member.status == "active")


def _locked(
    session: Session, slug: str, user_id: UUID | None, invite: str | None = None
) -> tuple[Exchange, datetime]:
    """Lock the exchange and apply any deadline that has passed. Callers commit."""
    exchange = session.scalar(
        select(Exchange)
        .where(Exchange.slug == slug)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if exchange is None or not _may_see(session, exchange, user_id, invite):
        raise _missing()
    now = _clock(session)
    # If the caller then refuses the request, this rolls back too. The next one reaches the same answer.
    advance(session, exchange, now)
    return exchange, now


def _is_due(exchange: Exchange, now: datetime) -> bool:
    return (
        (exchange.status == "open" and now >= exchange.join_deadline)
        or (exchange.status == "voting" and now >= exchange.voting_deadline)
        or (exchange.status == "review" and now >= exchange.matching_at)
    )


def advance(session: Session, exchange: Exchange, now: datetime) -> bool:
    """Apply every deadline that has passed. The row must be locked. Safe to repeat, and correct when late."""
    before = exchange.status
    if exchange.status == "open" and now >= exchange.join_deadline:
        if queries.member_count_at(session, exchange.id, exchange.join_deadline) < exchange.min_participants:
            _cancel(session, exchange, "too_few_people")
        else:
            exchange.status = "voting"
    if exchange.status == "voting" and now >= exchange.voting_deadline:
        options = queries.budgets(session, exchange.id)
        exchange.winning_amount_paise = winning_amount({o.amount_paise: o.votes for o in options})
        exchange.status = "review"
        if now < exchange.matching_at:
            _tell_members(session, exchange, "budget_decided")
    if exchange.status == "review" and now >= exchange.matching_at:
        session.flush()
        outcome = matching.match(session, exchange, now)
        if outcome == "too_few":
            _cancel(session, exchange, "too_few_people")
        elif outcome == "impossible" and matching.should_give_up(session, exchange, now):
            _cancel(session, exchange, "no_match")
    session.flush()
    return exchange.status != before


def _tell_members(session: Session, exchange: Exchange, kind: Kind, but: UUID | None = None) -> None:
    active = select(Member.user_id).where(Member.exchange_id == exchange.id, Member.status == "active")
    notifications.notify(session, [u for u in session.scalars(active) if u != but], kind, exchange.id)


def _cancel(session: Session, exchange: Exchange, reason: str, by: UUID | None = None) -> None:
    exchange.status, exchange.cancel_reason = "cancelled", reason
    _tell_members(session, exchange, "cancelled", but=by)
    matching.erase_addresses(session, exchange_id=exchange.id)
    boxes.settle(session, exchange.id)


def _find(session: Session, slug: str, user_id: UUID | None, invite: str | None = None) -> Exchange:
    """Read without a lock, unless a deadline has passed that nobody has applied yet."""
    exchange = session.scalar(select(Exchange).where(Exchange.slug == slug))
    if exchange is None or not _may_see(session, exchange, user_id, invite):
        raise _missing()
    if _is_due(exchange, _clock(session)):
        exchange, _ = _locked(session, slug, user_id, invite)
        session.commit()
    return exchange


def advance_due(session: Session) -> int:
    """Called by the scheduler. Each exchange is its own transaction; busy ones are left for next time."""
    now = _clock(session)
    due = list(
        session.scalars(
            select(Exchange.id).where(
                ((Exchange.status == "open") & (Exchange.join_deadline <= now))
                | ((Exchange.status == "voting") & (Exchange.voting_deadline <= now))
                | ((Exchange.status == "review") & (Exchange.matching_at <= now))
                | (Exchange.status == "matched")
            )
        )
    )
    session.commit()
    changed = 0
    for exchange_id in due:
        try:
            exchange = session.scalar(
                select(Exchange)
                .where(Exchange.id == exchange_id)
                .with_for_update(skip_locked=True)
                .execution_options(populate_existing=True)
            )
            if exchange:
                now = _clock(session)
                moved = advance(session, exchange, now)
                if exchange.status == "matched":
                    moved = sending.follow_up(session, exchange, now) or moved
                changed += moved
            session.commit()
        except Exception as exc:  # one broken exchange must not hold up the rest
            session.rollback()
            log.error("advance failed", extra={"error": type(exc).__name__, "exchange_id": str(exchange_id)})
    return changed


# ── Reading ──


def _join_block(session: Session, exchange: Exchange, count: int, user: User | None) -> JoinBlock | None:
    if exchange.status != "open":
        return "closed"
    if count >= exchange.max_participants:
        return "full"
    if user is None:
        return None
    if user.email_verified_at is None:
        return "email_not_verified"
    if record.owes_a_box(session, user.id):
        return "owes_a_box"
    if exchange.allowed_states is not None:
        profile = session.get(UserProfile, user.id)
        state = profile.state_code if profile else None
        if state is None:
            return "state_needed"
        if state not in exchange.allowed_states:
            return "outside_region"
    return None


def _detail(session: Session, exchange: Exchange, user: User | None) -> ExchangeDetail:
    count = queries.member_count(session, exchange.id)
    options = queries.budgets(session, exchange.id)
    member = queries.membership(session, exchange.id, user.id) if user else None
    active = member if member and member.status == "active" else None
    is_creator = user is not None and exchange.creator_id == user.id
    destination, needs = matching.own_destination(session, exchange, active) if active else (None, [])
    return ExchangeDetail.model_validate(
        {
            **queries.card_fields(exchange, count, [o.amount_paise for o in options]),
            "creator": queries.person(session, exchange.creator_id),
            "budgeting": _budgeting(session, exchange, active),
            "viewer": Viewer(
                is_member=active is not None,
                is_creator=is_creator,
                max_total_paise=active.max_total_paise if active else None,
                box=boxes.read(session, active.id) if active else None,
                needs=needs,
                destination=destination,
                parcel=matching.parcel_state(session, active, "primary") if active else "none",
                backup_parcel=matching.parcel_state(session, active, "backup") if active else "none",
                backup_volunteer=active.backup_volunteer if active else False,
                incoming=sending.incoming(session, exchange, active, _clock(session)) if active else None,
                join_block=None if active else _join_block(session, exchange, count, user),
            ),
            "invite_token": invite_token(exchange)
            if is_creator and exchange.visibility == "private"
            else None,
        }
    )


def _budgeting(session: Session, exchange: Exchange, member: Member | None) -> Budgeting:
    chosen = select(BudgetVote.option_id).where(BudgetVote.member_id == member.id) if member else None
    return Budgeting(
        options=queries.budgets(session, exchange.id),
        postage=estimate_postage(exchange.allowed_states),
        my_option_id=session.scalar(chosen) if chosen is not None else None,
    )


def read(session: Session, slug: str, user: User | None, invite: str | None) -> ExchangeDetail:
    return _detail(session, _find(session, slug, user.id if user else None, invite), user)


def read_budgets(session: Session, slug: str, user: User | None, invite: str | None) -> Budgeting:
    exchange = _find(session, slug, user.id if user else None, invite)
    member = queries.membership(session, exchange.id, user.id) if user else None
    return _budgeting(session, exchange, member if member and member.status == "active" else None)


def read_result(session: Session, slug: str, user: User | None, invite: str | None) -> Result:
    exchange = _find(session, slug, user.id if user else None, invite)
    if exchange.winning_amount_paise is None:
        raise AppError(409, "no_result", "The budget hasn't been decided.")
    options = queries.budgets(session, exchange.id)
    top = max(o.votes for o in options)
    return Result(
        winning_amount_paise=exchange.winning_amount_paise,
        tied=sum(o.votes == top for o in options) > 1,
        options=options,
    )


def list_members(session: Session, slug: str, user: User) -> list[MemberOut]:
    exchange = _find(session, slug, user.id)
    _require_member(session, exchange, user.id)
    return queries.members(session, exchange.id)


def list_mine(session: Session, user: User) -> list[ExchangeCard]:
    for slug in queries.my_slugs_to_check(session, user.id):
        _find(session, slug, user.id)
    return queries.mine(session, user.id)


# ── Creating and managing ──


def _slug(name: str) -> str:
    words = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:40].strip("-") or "exchange"
    return f"{words}-{''.join(secrets.choice('abcdefghjkmnpqrstuvwxyz23456789') for _ in range(6))}"


def _check_dates(dates: Dates, now: datetime) -> None:
    problem = None
    if dates.join_deadline < now + timedelta(hours=1):
        problem = "Joining has to stay open for at least an hour."
    elif dates.join_deadline > now + timedelta(days=90):
        problem = "Joining has to close within 90 days."
    elif dates.delivery_deadline > now + timedelta(days=180):
        problem = "Everything has to finish within 180 days."
    if problem:
        raise AppError(422, "invalid_input", problem, {"dates": problem})


def create(session: Session, user: User, data: ExchangeCreate, creation_key: UUID) -> ExchangeDetail:
    # Locking the person makes their simultaneous requests take turns, so a retry finds the first one.
    users.hold_account(session, user.id, alone=True)
    earlier = session.scalar(
        select(Exchange).where(Exchange.creator_id == user.id, Exchange.creation_key == creation_key)
    )
    if earlier:
        return _detail(session, earlier, user)
    running = session.scalar(
        select(func.count()).where(Exchange.creator_id == user.id, Exchange.status.in_(BEFORE_MATCHING))
    ) or 0  # fmt: skip
    if running >= MAX_RUNNING:
        raise AppError(409, "too_many_exchanges", f"You can run up to {MAX_RUNNING} exchanges at a time.")
    now = _clock(session)
    _check_dates(data.dates, now)
    exchange = Exchange(
        creator_id=user.id,
        creation_key=creation_key,
        slug=_slug(data.name),
        **data.model_dump(exclude={"budgets_paise", "dates"}),
        **data.dates.model_dump(),
    )
    block = _join_block(session, _with_status(exchange), 0, user)
    if block in ("state_needed", "outside_region"):
        message = "You take part too, so include your own state. You can set it in your profile."
        raise AppError(422, "invalid_input", message, {"allowed_states": message})
    session.add(exchange)
    session.flush()
    session.add_all(BudgetOption(exchange_id=exchange.id, amount_paise=a) for a in data.budgets_paise)
    session.add(Member(exchange_id=exchange.id, user_id=user.id, joined_at=now))
    session.commit()
    return _detail(session, exchange, user)


def _with_status(exchange: Exchange) -> Exchange:
    exchange.status = "open"
    return exchange


def _require_creator(exchange: Exchange, user: User) -> None:
    if exchange.creator_id != user.id:
        raise AppError(403, "not_the_creator", "Only the person who created this exchange can do that.")


def update(session: Session, slug: str, user: User, data: ExchangeUpdate) -> ExchangeDetail:
    """Terms people relied on when joining stay fixed: dates once anyone else is in, budgets once voted on."""
    exchange, now = _locked(session, slug, user.id)
    _require_creator(exchange, user)
    if exchange.status not in BEFORE_MATCHING:
        raise AppError(409, "too_late", "This exchange can't be changed any more.")
    changes = data.model_dump(exclude_none=True, exclude={"budgets_paise", "dates"})
    options = queries.budgets(session, exchange.id)
    if data.dates is not None and data.dates != Dates.model_validate(exchange, from_attributes=True):
        others = session.scalar(
            select(func.count()).where(Member.exchange_id == exchange.id, Member.user_id != user.id)
        )
        if others or exchange.status != "open":
            raise _fixed("dates", "Dates can't change once someone else has joined.")
        _check_dates(data.dates, now)
        changes |= data.dates.model_dump()
    if data.max_participants is not None and data.max_participants != exchange.max_participants:
        floor = max(queries.member_count(session, exchange.id), exchange.min_participants)
        if exchange.status != "open" or data.max_participants < floor:
            raise _fixed(
                "max_participants", f"The most has to be at least {floor}, and joining must be open."
            )
    if data.budgets_paise is not None and data.budgets_paise != [o.amount_paise for o in options]:
        if exchange.status != "open" or any(o.votes for o in options):
            raise _fixed("budgets_paise", "Budgets can't change once someone has voted.")
        session.execute(delete(BudgetOption).where(BudgetOption.exchange_id == exchange.id))
        session.add_all(BudgetOption(exchange_id=exchange.id, amount_paise=a) for a in data.budgets_paise)
    for name, value in changes.items():
        setattr(exchange, name, value)
    session.commit()
    return _detail(session, exchange, user)


def _fixed(field: str, message: str) -> AppError:
    return AppError(409, "too_late", message, {field: message})


def cancel(session: Session, slug: str, user: User) -> ExchangeDetail:
    exchange, _ = _locked(session, slug, user.id)
    _require_creator(exchange, user)
    if exchange.cancel_reason != "creator":
        if exchange.status not in BEFORE_MATCHING:
            raise AppError(409, "too_late", "This exchange can't be cancelled any more.")
        _cancel(session, exchange, "creator", by=user.id)
    session.commit()
    return _detail(session, exchange, user)


def renew_invite(session: Session, slug: str, user: User) -> ExchangeDetail:
    exchange, _ = _locked(session, slug, user.id)
    _require_creator(exchange, user)
    exchange.invite_version += 1
    session.commit()
    return _detail(session, exchange, user)


# ── Taking part ──

_REFUSALS: dict[JoinBlock, tuple[int, str, str]] = {
    "closed": (409, "joining_closed", "This exchange isn't taking new people any more."),
    "full": (409, "exchange_full", "This exchange is full."),
    "email_not_verified": (403, "email_not_verified", "Confirm your email first."),
    "state_needed": (
        422,
        "state_needed",
        "This is for certain states only. Add yours to your profile first.",
    ),
    "owes_a_box": (
        403,
        "owes_a_box",
        "You haven't sent a box you promised in an earlier exchange. Write to us to put it right.",
    ),
    "outside_region": (422, "outside_region", "This exchange is only for people in certain states."),
}


def join(session: Session, slug: str, user: User, invite: str | None, ceiling: int | None) -> ExchangeDetail:
    users.hold_account(session, user.id)
    exchange, now = _locked(session, slug, user.id, invite)
    member = queries.membership(session, exchange.id, user.id)
    if member is None or member.status != "active":
        block = _join_block(session, exchange, queries.member_count(session, exchange.id), user)
        if block:
            raise AppError(*_REFUSALS[block])
        if member is None:
            member = Member(exchange_id=exchange.id, user_id=user.id)
            session.add(member)
        member.status, member.joined_at, member.ended_at = "active", now, None
        member.max_total_paise = ceiling
    session.commit()
    return _detail(session, exchange, user)


def _require_member(session: Session, exchange: Exchange, user_id: UUID) -> Member:
    member = queries.membership(session, exchange.id, user_id)
    if member is None or member.status != "active":
        raise AppError(403, "not_a_member", "You're not in this exchange.")
    return member


def _end_membership(session: Session, exchange: Exchange, member: Member, now: datetime, reason: str) -> None:
    member.status, member.ended_at, member.max_total_paise = "left", now, None
    boxes.unpack(session, member.id)
    if exchange.status == "matched":
        member.status, member.withdrawal_reason = "withdrawn", reason
        if matching.withdraw(session, exchange, member, now):
            sending.find_backups(session, exchange, now)
        else:
            _cancel(session, exchange, "too_few_people")
    elif now < exchange.voting_deadline:  # afterwards the result is fixed, and so are the votes behind it
        session.execute(delete(BudgetVote).where(BudgetVote.member_id == member.id))


def leave(session: Session, slug: str, user: User, reason: str | None) -> None:
    exchange, now = _locked(session, slug, user.id)
    member = _require_member(session, exchange, user.id)
    if exchange.status not in (*BEFORE_MATCHING, "matched"):
        raise AppError(409, "too_late", "This exchange is already over.")
    if exchange.status == "matched" and reason is None:
        # Also protects someone whose page still says leaving is free.
        message = "People have been matched, so choose a reason for withdrawing."
        raise AppError(422, "reason_needed", message, {"reason": message})
    if exchange.status == "matched" and matching.parcel_state(session, member, "primary") == "sent":
        raise AppError(409, "already_sent", "You've sent your box, so there's nothing left to withdraw from.")
    _end_membership(session, exchange, member, now, reason or "")
    session.commit()


def leave_all(session: Session, user_id: UUID, reason: str = "account deleted") -> None:
    """For account deletion and suspension. The caller holds the person's lock and commits."""
    slugs = session.scalars(
        select(Exchange.slug)
        .join(Member, Member.exchange_id == Exchange.id)
        .where(Member.user_id == user_id, Member.status == "active")
        .where(Exchange.status.in_([*BEFORE_MATCHING, "matched"]))
        .order_by(Exchange.id)
    )
    for slug in list(slugs):
        exchange = session.scalar(
            select(Exchange)
            .where(Exchange.slug == slug)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        member = queries.membership(session, exchange.id, user_id) if exchange else None
        if exchange and member and member.status == "active" and exchange.status != "cancelled":
            _end_membership(session, exchange, member, _clock(session), reason)


def set_ceiling(session: Session, slug: str, user: User, ceiling: int | None) -> ExchangeDetail:
    exchange, _ = _locked(session, slug, user.id)
    _require_member(session, exchange, user.id).max_total_paise = ceiling
    session.commit()
    return _detail(session, exchange, user)


def vote(session: Session, slug: str, user: User, option_id: UUID) -> Budgeting:
    exchange, now = _locked(session, slug, user.id)
    member = _require_member(session, exchange, user.id)
    if exchange.status not in ("open", "voting"):
        raise AppError(409, "voting_closed", "Voting has closed, so this vote wasn't counted.")
    if not any(o.id == option_id for o in queries.budgets(session, exchange.id)):
        message = "That budget isn't one of the choices. Reload to see the current ones."
        raise AppError(422, "unknown_option", message)
    ballot = insert(BudgetVote).values(
        member_id=member.id, exchange_id=exchange.id, option_id=option_id, voted_at=now
    )
    session.execute(
        ballot.on_conflict_do_update(
            index_elements=[BudgetVote.member_id],
            set_={"option_id": ballot.excluded.option_id, "voted_at": ballot.excluded.voted_at},
        )
    )
    session.commit()
    return _budgeting(session, exchange, member)


def pack(session: Session, slug: str, user: User, data: BoxIn) -> ExchangeDetail:
    # Redrawing a photo takes a moment, so it happens before the exchange is locked for everyone else.
    photo = photos.clean(data.photo) if data.photo else None
    exchange, now = _locked(session, slug, user.id)
    member = _require_member(session, exchange, user.id)
    if exchange.status not in BEFORE_MATCHING:
        raise AppError(409, "too_late", "People have been matched, so your box can't be changed.")
    boxes.pack(session, member, data, photo, now)
    session.commit()
    return _detail(session, exchange, user)


# ── After matching ──


def read_assignment(session: Session, slug: str, user: User, kind: AssignmentKind) -> AssignmentOut:
    exchange = _find(session, slug, user.id)
    return matching.read_assignment(session, exchange, _require_member(session, exchange, user.id), kind)


def open_parcel(session: Session, slug: str, user: User, kind: AssignmentKind) -> AssignmentOut:
    exchange = _find(session, slug, user.id)
    matching.open_parcel(session, _require_member(session, exchange, user.id), kind)
    session.commit()
    session.expire_all()
    return read_assignment(session, slug, user, kind)


def open_address(session: Session, slug: str, user: User, kind: AssignmentKind) -> FullAddress:
    exchange, _ = _locked(session, slug, user.id)
    address = sending.open_address(session, exchange, _require_member(session, exchange, user.id), kind)
    session.commit()
    return address


def mark_sent(session: Session, slug: str, user: User, kind: AssignmentKind, data: SentIn) -> AssignmentOut:
    exchange, now = _locked(session, slug, user.id)
    sending.mark_sent(session, exchange, _require_member(session, exchange, user.id), kind, data, now)
    session.commit()
    return read_assignment(session, slug, user, kind)


def mark_received(session: Session, slug: str, user: User, thank_you: str) -> ExchangeDetail:
    exchange, now = _locked(session, slug, user.id)
    sending.mark_received(session, exchange, _require_member(session, exchange, user.id), thank_you, now)
    session.commit()
    return _detail(session, exchange, user)


def report_problem(session: Session, slug: str, user: User, data: ProblemIn) -> ExchangeDetail:
    exchange, now = _locked(session, slug, user.id)
    sending.report_problem(session, exchange, _require_member(session, exchange, user.id), data, now)
    session.commit()
    return _detail(session, exchange, user)


def volunteer(session: Session, slug: str, user: User, willing: bool) -> ExchangeDetail:
    exchange, now = _locked(session, slug, user.id)
    _require_member(session, exchange, user.id).backup_volunteer = willing
    if exchange.status == "matched":
        sending.find_backups(session, exchange, now)
    session.commit()
    return _detail(session, exchange, user)


def cancel_by_admin(session: Session, exchange_id: UUID) -> None:
    exchange = session.scalar(
        select(Exchange)
        .where(Exchange.id == exchange_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if exchange and exchange.status not in ("completed", "cancelled"):
        _cancel(session, exchange, "admin")


def _locked_for_admin(session: Session, slug: str) -> tuple[Exchange, datetime]:
    exchange = session.scalar(select(Exchange).where(Exchange.slug == slug).with_for_update())
    if exchange is None:
        raise _missing()
    now = _clock(session)
    advance(session, exchange, now)
    return exchange, now


def _match_status(session: Session, exchange: Exchange) -> MatchStatus:
    return MatchStatus.model_validate(
        {"status": exchange.status, "participant_count": queries.member_count(session, exchange.id)}
    )


def match_now(session: Session, slug: str) -> MatchStatus:
    """Apply whatever is due without waiting for the scheduler. Never matches early or twice."""
    exchange, _ = _locked_for_admin(session, slug)
    session.commit()
    return _match_status(session, exchange)


def rematch(session: Session, slug: str, admin: User, reason: str) -> MatchStatus:
    exchange, now = _locked_for_admin(session, slug)
    if exchange.status != "matched":
        raise AppError(409, "not_matched", "Only a matched exchange can be rematched.")
    matching.rematch(session, exchange, admin.id, reason, now)
    session.commit()
    return _match_status(session, exchange)
