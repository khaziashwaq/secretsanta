from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    LargeBinary,
    SmallInteger,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class MatchRun(Base):
    """The record of every attempt to match, repair or rematch. Never shown to members."""

    __tablename__ = "match_runs"
    __table_args__ = (
        CheckConstraint("kind IN ('initial','repair','admin_rematch','backup')", name="kind"),
        CheckConstraint("status IN ('succeeded','failed')", name="status"),
        CheckConstraint(
            "kind <> 'admin_rematch' OR (triggered_by IS NOT NULL AND reason IS NOT NULL)", name="accountable"
        ),
        Index(
            "uq_match_runs_one_initial",
            "exchange_id",
            unique=True,
            postgresql_where=text("kind = 'initial' AND status = 'succeeded'"),
        ),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    exchange_id: Mapped[UUID] = mapped_column(ForeignKey("exchanges.id"), index=True)
    kind: Mapped[str]
    status: Mapped[str]
    triggered_by: Mapped[UUID | None] = mapped_column(ForeignKey("users.id"), index=True)
    reason: Mapped[str | None]
    created_at: Mapped[datetime]


class Assignment(Base):
    """Who gives to whom. A changed match is a new row; the old one is ended, never edited.

    A volunteer's extra gift is a "backup". "defaulted" means it was never sent, "lost" that it never arrived.
    """

    __tablename__ = "assignments"
    __table_args__ = (
        ForeignKeyConstraint(
            ["santa_id", "exchange_id"], ["exchange_members.id", "exchange_members.exchange_id"]
        ),
        ForeignKeyConstraint(
            ["recipient_id", "exchange_id"], ["exchange_members.id", "exchange_members.exchange_id"]
        ),
        CheckConstraint("santa_id <> recipient_id", name="not_self"),
        CheckConstraint("kind IN ('primary','backup')", name="kind"),
        CheckConstraint("status IN ('active','superseded','defaulted','lost')", name="status"),
        CheckConstraint("(status = 'active') = (ended_at IS NULL)", name="ended"),
        Index(
            "uq_assignments_gives_once",
            "santa_id",
            "kind",
            unique=True,
            postgresql_where=text("status = 'active'"),
        ),
        Index(
            "uq_assignments_receives_once",
            "recipient_id",
            unique=True,
            postgresql_where=text("status = 'active'"),
        ),
        Index("ix_assignments_exchange_id", "exchange_id"),
        Index("ix_assignments_santa_id_exchange_id", "santa_id", "exchange_id"),
        Index("ix_assignments_recipient_id_exchange_id", "recipient_id", "exchange_id"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    exchange_id: Mapped[UUID]
    match_run_id: Mapped[UUID] = mapped_column(ForeignKey("match_runs.id"), index=True)
    santa_id: Mapped[UUID]
    recipient_id: Mapped[UUID]
    kind: Mapped[str] = mapped_column(server_default="primary", default="primary")
    status: Mapped[str] = mapped_column(server_default="active", default="active")
    created_at: Mapped[datetime]
    opened_at: Mapped[datetime | None]  # when the Santa opened the parcel to see who it is for
    ended_at: Mapped[datetime | None]


class DeliveryAddress(Base):
    """Where a member's gift goes: a sealed copy made at matching, so later edits can't misdirect a parcel.

    Sealed to the membership and its owner, and erased when the membership ends.
    """

    __tablename__ = "delivery_addresses"
    __table_args__ = (CheckConstraint("octet_length(nonce) = 12", name="nonce"),)

    member_id: Mapped[UUID] = mapped_column(
        ForeignKey("exchange_members.id", ondelete="CASCADE"), primary_key=True
    )
    key_version: Mapped[int] = mapped_column(SmallInteger)
    ciphertext: Mapped[bytes] = mapped_column(LargeBinary)
    nonce: Mapped[bytes] = mapped_column(LargeBinary)
    pin_code: Mapped[str]
    city: Mapped[str]
    state_code: Mapped[str]
    created_at: Mapped[datetime]
