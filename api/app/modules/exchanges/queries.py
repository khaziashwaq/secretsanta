"""Reads. Everything that changes data is in service.py."""

import base64
import binascii
from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from sqlalchemy import Select, and_, exists, func, or_, select, tuple_
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.modules.auth.models import User
from app.modules.exchanges.models import BudgetOption, BudgetVote, Exchange, Member
from app.modules.exchanges.schemas import BudgetOut, Dates, ExchangeCard, ExchangePage, MemberOut, Person
from app.modules.shipping.tariff import estimate_postage
from app.modules.users.models import UserProfile

Sort = Literal["closing", "newest"]


def member_count(session: Session, exchange_id: UUID) -> int:
    return session.scalar(
        select(func.count()).where(Member.exchange_id == exchange_id, Member.status == "active")
    ) or 0  # fmt: skip


def member_count_at(session: Session, exchange_id: UUID, moment: datetime) -> int:
    """Members at a past moment, so a late scheduler reaches the same answer as a punctual one."""
    return session.scalar(
        select(func.count()).where(
            Member.exchange_id == exchange_id,
            Member.joined_at <= moment,
            or_(Member.ended_at.is_(None), Member.ended_at > moment),
        )
    ) or 0  # fmt: skip


def membership(session: Session, exchange_id: UUID, user_id: UUID) -> Member | None:
    return session.scalar(
        select(Member)
        .where(Member.exchange_id == exchange_id, Member.user_id == user_id)
        .execution_options(populate_existing=True)
    )


def budgets(session: Session, exchange_id: UUID) -> list[BudgetOut]:
    rows = session.execute(
        select(BudgetOption.id, BudgetOption.amount_paise, func.count(BudgetVote.member_id))
        .outerjoin(BudgetVote, BudgetVote.option_id == BudgetOption.id)
        .where(BudgetOption.exchange_id == exchange_id)
        .group_by(BudgetOption.id)
        .order_by(BudgetOption.amount_paise)
    )
    return [BudgetOut(id=i, amount_paise=a, votes=v) for i, a, v in rows]


def person(session: Session, user_id: UUID) -> Person | None:
    profile = session.get(UserProfile, user_id)
    return Person.model_validate(profile, from_attributes=True) if profile else None


def members(session: Session, exchange_id: UUID) -> list[MemberOut]:
    rows = session.scalars(
        select(UserProfile)
        .join(Member, Member.user_id == UserProfile.user_id)
        .where(Member.exchange_id == exchange_id, Member.status == "active")
        .order_by(Member.joined_at, Member.id)
    )
    return [MemberOut.model_validate(row, from_attributes=True) for row in rows]


_COUNT = (
    select(func.count())
    .select_from(Member)
    .where(Member.exchange_id == Exchange.id, Member.status == "active")
    .correlate(Exchange)
    .scalar_subquery()
)
_BUDGETS = (
    select(func.array_agg(BudgetOption.amount_paise.distinct()))  # distinct also sorts
    .where(BudgetOption.exchange_id == Exchange.id)
    .correlate(Exchange)
    .scalar_subquery()
)


def card_fields(exchange: Exchange, count: int, amounts: list[int]) -> dict[str, Any]:
    columns = (
        "slug", "name", "description", "theme", "cover_key", "visibility", "allowed_states", "status",
        "cancel_reason", "min_participants", "max_participants", "winning_amount_paise",
    )  # fmt: skip
    return {
        **{name: getattr(exchange, name) for name in columns},
        "member_count": count,
        "budgets_paise": sorted(amounts),
        "dates": {name: getattr(exchange, name) for name in Dates.model_fields},
        "postage": estimate_postage(exchange.allowed_states),
    }


def _cards(session: Session, query: Select[Exchange, int, list[int]]) -> list[tuple[Exchange, ExchangeCard]]:
    return [
        (exchange, ExchangeCard.model_validate(card_fields(exchange, count, amounts)))
        for exchange, count, amounts in session.execute(query)
    ]


def _encode(moment: datetime, row_id: UUID) -> str:
    return base64.urlsafe_b64encode(f"{moment.isoformat()} {row_id}".encode()).decode()


def _decode(cursor: str) -> tuple[datetime, UUID]:
    try:
        moment, row_id = base64.urlsafe_b64decode(cursor).decode().split(" ")
        return datetime.fromisoformat(moment), UUID(row_id)
    except (ValueError, binascii.Error) as exc:
        raise AppError(422, "invalid_input", "That page link isn't valid.") from exc


def discover(
    session: Session,
    *,
    q: str,
    theme: str | None,
    state: str | None,
    budget_max_paise: int | None,
    sort: Sort,
    cursor: str | None,
    limit: int,
) -> ExchangePage:
    """Public exchanges still open to join. Private ones never appear here."""
    query = select(Exchange, _COUNT, _BUDGETS).where(
        Exchange.visibility == "public", Exchange.status == "open", Exchange.join_deadline > func.now()
    )
    for word in q.split()[:6]:
        query = query.where(
            or_(
                Exchange.name.icontains(word, autoescape=True),
                Exchange.description.icontains(word, autoescape=True),
            )
        )
    if theme:
        query = query.where(Exchange.theme == theme)
    if state:
        query = query.where(or_(Exchange.allowed_states.is_(None), Exchange.allowed_states.contains([state])))
    if budget_max_paise:
        query = query.where(
            exists().where(
                and_(BudgetOption.exchange_id == Exchange.id, BudgetOption.amount_paise <= budget_max_paise)
            )
        )
    column = Exchange.join_deadline if sort == "closing" else Exchange.created_at
    position = tuple_(column, Exchange.id)
    if cursor:
        last = _decode(cursor)
        query = query.where(position > last if sort == "closing" else position < last)
    order = (column, Exchange.id) if sort == "closing" else (column.desc(), Exchange.id.desc())
    rows = _cards(session, query.order_by(*order).limit(limit + 1))
    more = len(rows) > limit
    rows = rows[:limit]
    final = rows[-1][0] if more else None
    return ExchangePage(
        items=[card for _, card in rows],
        next_cursor=_encode(getattr(final, column.key), final.id) if final else None,
    )


def _mine(user_id: UUID) -> Any:
    return or_(
        Exchange.creator_id == user_id,
        exists().where(
            and_(Member.exchange_id == Exchange.id, Member.user_id == user_id, Member.status == "active")
        ),
    )


def my_slugs_to_check(session: Session, user_id: UUID) -> list[str]:
    return list(
        session.scalars(
            select(Exchange.slug).where(_mine(user_id), Exchange.status.in_(["open", "voting", "review"]))
        )
    )


def mine(session: Session, user_id: UUID) -> list[ExchangeCard]:
    finished = Exchange.status.in_(["completed", "cancelled"])
    query = (
        select(Exchange, _COUNT, _BUDGETS)
        .where(_mine(user_id))
        .order_by(finished, Exchange.matching_at.desc(), Exchange.id)
        .limit(100)
    )
    return [card for _, card in _cards(session, query)]


def is_active(session: Session, user_id: UUID) -> bool:
    """Checks the account and holds off its deletion until this request is done."""
    return bool(
        session.scalar(
            select(User.id)
            .where(User.id == user_id, User.status == "active")
            .with_for_update(read=True, key_share=True)
        )
    )
