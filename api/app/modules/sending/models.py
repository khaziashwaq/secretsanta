from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import CheckConstraint, ForeignKey, Index, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class Shipment(Base):
    """A gift its Santa has posted. The recipient never sees the courier or tracking number."""

    __tablename__ = "shipments"
    __table_args__ = (
        CheckConstraint("carrier IN ('india_post','dtdc','delhivery','blue_dart','other')", name="carrier"),
    )

    assignment_id: Mapped[UUID] = mapped_column(ForeignKey("assignments.id"), primary_key=True)
    carrier: Mapped[str]
    tracking_number: Mapped[str | None]
    sent_at: Mapped[datetime]
    received_at: Mapped[datetime | None]
    thank_you: Mapped[str] = mapped_column(server_default="", default="")


class Problem(Base):
    """Something wrong with a gift someone should receive. Administrators close these."""

    __tablename__ = "problems"
    __table_args__ = (
        CheckConstraint("kind IN ('missing','damaged','unsafe','no_santa')", name="kind"),
        CheckConstraint("(resolved_at IS NULL) = (resolution IS NULL)", name="resolved"),
        Index("uq_problems_one_open", "member_id", unique=True, postgresql_where=text("resolved_at IS NULL")),
        Index("ix_problems_member_id", "member_id"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    member_id: Mapped[UUID] = mapped_column(ForeignKey("exchange_members.id"))
    kind: Mapped[str]
    details: Mapped[str] = mapped_column(server_default="", default="")
    resolution: Mapped[str | None]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    resolved_at: Mapped[datetime | None]
