from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import BigInteger, CheckConstraint, ForeignKey, ForeignKeyConstraint, Index, Text, func, text
from sqlalchemy import UniqueConstraint as Unique
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class Exchange(Base):
    __tablename__ = "exchanges"
    __table_args__ = (
        Unique("creator_id", "creation_key"),  # a retried "publish" finds the first one
        CheckConstraint("char_length(name) BETWEEN 3 AND 80", name="name"),
        CheckConstraint("visibility IN ('public','private')", name="visibility"),
        CheckConstraint(
            "status IN ('open','voting','review','matched','completed','cancelled')", name="status"
        ),
        CheckConstraint(
            "cancel_reason IN ('too_few_people','creator','no_match','admin')", name="cancel_reason"
        ),
        CheckConstraint("(status = 'cancelled') = (cancel_reason IS NOT NULL)", name="cancelled_has_reason"),
        CheckConstraint(
            "status IN ('open','voting','cancelled') OR winning_amount_paise IS NOT NULL", name="decided"
        ),
        CheckConstraint(
            "min_participants >= 3 AND min_participants <= max_participants AND max_participants <= 500",
            name="participants",
        ),
        CheckConstraint("cardinality(allowed_states) > 0", name="allowed_states"),
        # The 24 hours are everyone's chance to leave if the budget is too high.
        CheckConstraint(
            "join_deadline <= voting_deadline AND voting_deadline + interval '24 hours' <= matching_at"
            " AND matching_at < dispatch_deadline AND dispatch_deadline < delivery_deadline",
            name="dates",
        ),
        Index(
            "ix_exchanges_discovery",
            "join_deadline",
            "id",
            postgresql_where=text("visibility = 'public' AND status = 'open'"),
        ),
        Index("ix_exchanges_status", "status"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    creator_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    creation_key: Mapped[UUID]
    slug: Mapped[str] = mapped_column(unique=True)
    name: Mapped[str]
    description: Mapped[str] = mapped_column(server_default="")
    theme: Mapped[str]
    cover_key: Mapped[str]
    visibility: Mapped[str]
    invite_version: Mapped[int] = mapped_column(server_default=text("1"), default=1)
    allowed_states: Mapped[list[str] | None] = mapped_column(ARRAY(Text))  # null means all of India
    min_participants: Mapped[int]
    max_participants: Mapped[int]
    status: Mapped[str] = mapped_column(server_default="open", default="open")
    cancel_reason: Mapped[str | None]
    winning_amount_paise: Mapped[int | None] = mapped_column(BigInteger)
    join_deadline: Mapped[datetime]
    voting_deadline: Mapped[datetime]
    matching_at: Mapped[datetime]
    dispatch_deadline: Mapped[datetime]
    delivery_deadline: Mapped[datetime]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now(), onupdate=func.now())


class Member(Base):
    __tablename__ = "exchange_members"
    __table_args__ = (
        Unique("exchange_id", "user_id"),  # joining again reactivates the same row
        Unique("id", "exchange_id"),
        CheckConstraint("status IN ('active','left','withdrawn','removed')", name="status"),
        CheckConstraint("(status = 'active') = (ended_at IS NULL)", name="ended"),
        CheckConstraint("max_total_paise > 0", name="max_total"),
        CheckConstraint("(status = 'withdrawn') = (withdrawal_reason IS NOT NULL)", name="withdrawal"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    exchange_id: Mapped[UUID] = mapped_column(ForeignKey("exchanges.id"))
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), index=True)
    status: Mapped[str] = mapped_column(server_default="active", default="active")
    max_total_paise: Mapped[int | None] = mapped_column(BigInteger)  # private to this member
    joined_at: Mapped[datetime]
    ended_at: Mapped[datetime | None]
    backup_volunteer: Mapped[bool] = mapped_column(server_default=text("false"), default=False)
    withdrawal_reason: Mapped[str | None]  # only after matching; never shown to other members


class BudgetOption(Base):
    __tablename__ = "budget_options"
    __table_args__ = (
        Unique("exchange_id", "amount_paise"),
        Unique("id", "exchange_id"),
        CheckConstraint(
            "amount_paise BETWEEN 10000 AND 1000000 AND mod(amount_paise, 100) = 0", name="amount_paise"
        ),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    exchange_id: Mapped[UUID] = mapped_column(ForeignKey("exchanges.id", ondelete="CASCADE"))
    amount_paise: Mapped[int] = mapped_column(BigInteger)


class BudgetVote(Base):
    """The primary key allows one vote each. The paired keys keep votes inside their own exchange."""

    __tablename__ = "budget_votes"
    __table_args__ = (
        ForeignKeyConstraint(
            ["member_id", "exchange_id"],
            ["exchange_members.id", "exchange_members.exchange_id"],
            ondelete="CASCADE",
        ),
        ForeignKeyConstraint(
            ["option_id", "exchange_id"], ["budget_options.id", "budget_options.exchange_id"]
        ),
        Index("ix_budget_votes_option_id_exchange_id", "option_id", "exchange_id"),
    )

    member_id: Mapped[UUID] = mapped_column(primary_key=True)
    exchange_id: Mapped[UUID]
    option_id: Mapped[UUID]
    voted_at: Mapped[datetime]
