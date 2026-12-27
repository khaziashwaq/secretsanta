from datetime import date, datetime
from uuid import UUID, uuid4

from sqlalchemy import CheckConstraint, ForeignKey, Index, LargeBinary, SmallInteger, Text, func, text
from sqlalchemy.dialects.postgresql import ARRAY, CITEXT
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class Club(Base):
    __tablename__ = "clubs"
    __table_args__ = (
        CheckConstraint("slug ~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$'", name="slug"),
        CheckConstraint("price_paise BETWEEN 100 AND 10000000", name="price"),
        CheckConstraint("wait_days BETWEEN 5 AND 60", name="wait_days"),
        CheckConstraint("plan IN ('free','paid','founder')", name="plan"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    owner_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), unique=True)
    slug: Mapped[str] = mapped_column(unique=True)
    name: Mapped[str]
    tagline: Mapped[str] = mapped_column(server_default="", default="")
    about: Mapped[str] = mapped_column(server_default="", default="")
    price_paise: Mapped[int]
    price_note: Mapped[str] = mapped_column(server_default="", default="")
    payment_url: Mapped[str]
    instagram: Mapped[str] = mapped_column(server_default="", default="")
    color: Mapped[str] = mapped_column(server_default="forest", default="forest")
    refund_policy: Mapped[str] = mapped_column(server_default="", default="")
    lost_policy: Mapped[str] = mapped_column(server_default="", default="")
    # How long after posting a member waits before reporting a parcel lost.
    wait_days: Mapped[int] = mapped_column(SmallInteger, server_default="21", default=21)
    accepting: Mapped[bool] = mapped_column(server_default=text("true"), default=True)
    reminders: Mapped[bool] = mapped_column(server_default=text("true"), default=True)
    # Set by an administrator. Founders joined before there was a price and never pay.
    plan: Mapped[str] = mapped_column(server_default="free", default="free")
    hidden_at: Mapped[datetime | None]  # set by an administrator
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class ClubBox(Base):
    """One month's envelope. Open to orders through the whole of `closes_on`, India time."""

    __tablename__ = "club_boxes"
    __table_args__ = (
        CheckConstraint("posts_on > closes_on", name="dates"),
        Index("ix_club_boxes_club_id_closes_on", "club_id", "closes_on"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    club_id: Mapped[UUID] = mapped_column(ForeignKey("clubs.id", ondelete="CASCADE"))
    title: Mapped[str]
    description: Mapped[str] = mapped_column(server_default="", default="")
    items: Mapped[list[str]] = mapped_column(ARRAY(Text), server_default=text("'{}'"))
    closes_on: Mapped[date]
    posts_on: Mapped[date]
    reminded_on: Mapped[date | None]  # the last day the owner was emailed about a post
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class ClubPhoto(Base):
    __tablename__ = "club_photos"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    box_id: Mapped[UUID] = mapped_column(ForeignKey("club_boxes.id", ondelete="CASCADE"), index=True)
    caption: Mapped[str] = mapped_column(server_default="", default="")
    data: Mapped[bytes] = mapped_column(LargeBinary, deferred=True)
    created_at: Mapped[datetime] = mapped_column(server_default=func.clock_timestamp())


class ClubMember(Base):
    """Someone who gets the mail. They have no account; a signed private link stands in for one."""

    __tablename__ = "club_members"
    __table_args__ = (
        CheckConstraint("status IN ('active','paused','cancelled')", name="status"),
        CheckConstraint("(ciphertext IS NULL) = (nonce IS NULL)", name="sealed"),
        Index("uq_club_members_club_id_email", "club_id", "email", unique=True),
        Index("ix_club_members_to_erase", "cancelled_at", postgresql_where=text("ciphertext IS NOT NULL")),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    club_id: Mapped[UUID] = mapped_column(ForeignKey("clubs.id", ondelete="CASCADE"))
    email: Mapped[str] = mapped_column(CITEXT)
    status: Mapped[str] = mapped_column(server_default="active", default="active")
    # The whole address, name and phone, sealed. Erased a while after someone cancels.
    key_version: Mapped[int | None] = mapped_column(SmallInteger)
    ciphertext: Mapped[bytes | None] = mapped_column(LargeBinary)
    nonce: Mapped[bytes | None] = mapped_column(LargeBinary)
    joined_at: Mapped[datetime] = mapped_column(server_default=func.now())
    cancelled_at: Mapped[datetime | None]


class ClubParcel(Base):
    """One member's envelope for one box. Exists once the owner says it is paid for."""

    __tablename__ = "club_parcels"
    __table_args__ = (
        CheckConstraint("email_status IN ('none','pending','sent','failed')", name="email_status"),
        CheckConstraint("lost_at IS NULL OR posted_at IS NOT NULL", name="lost"),
        Index("ix_club_parcels_member_id", "member_id"),
        Index("ix_club_parcels_to_email", "posted_at", postgresql_where=text("email_status = 'pending'")),
    )

    box_id: Mapped[UUID] = mapped_column(ForeignKey("club_boxes.id", ondelete="CASCADE"), primary_key=True)
    member_id: Mapped[UUID] = mapped_column(
        ForeignKey("club_members.id", ondelete="CASCADE"), primary_key=True
    )
    paid_at: Mapped[datetime] = mapped_column(server_default=func.now())
    posted_at: Mapped[datetime | None]
    tracking: Mapped[str] = mapped_column(server_default="", default="")
    email_status: Mapped[str] = mapped_column(server_default="none", default="none")
    email_attempts: Mapped[int] = mapped_column(SmallInteger, server_default="0", default=0)
    lost_at: Mapped[datetime | None]
    lost_note: Mapped[str] = mapped_column(server_default="", default="")
    sorted_at: Mapped[datetime | None]
