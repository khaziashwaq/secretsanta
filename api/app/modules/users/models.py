from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import CheckConstraint, ForeignKey, Index, LargeBinary, SmallInteger, Text, func, text
from sqlalchemy.dialects.postgresql import ARRAY, CITEXT
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base

PIN_CHECK = "pin_code ~ '^[1-9][0-9]{5}$'"


class UserProfile(Base):
    """Public details, except the PIN code, which only feeds postage estimates."""

    __tablename__ = "user_profiles"
    __table_args__ = (
        CheckConstraint("username ~ '^[a-z0-9_]{3,24}$'", name="username"),
        CheckConstraint("char_length(display_name) BETWEEN 1 AND 40", name="display_name"),
        CheckConstraint(PIN_CHECK, name="pin_code"),
    )

    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    username: Mapped[str] = mapped_column(CITEXT, unique=True)
    display_name: Mapped[str]
    avatar_key: Mapped[str] = mapped_column(server_default="parcel")
    city: Mapped[str | None]
    state_code: Mapped[str | None]
    pin_code: Mapped[str | None]
    interests: Mapped[list[str]] = mapped_column(ARRAY(Text), server_default=text("'{}'"))
    liked_categories: Mapped[list[str]] = mapped_column(ARRAY(Text), server_default=text("'{}'"))
    disliked_categories: Mapped[list[str]] = mapped_column(ARRAY(Text), server_default=text("'{}'"))
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now(), onupdate=func.now())


class Address(Base):
    """Name, phone and street are sealed in `ciphertext`. PIN, city and state stay readable for quoting."""

    __tablename__ = "addresses"
    __table_args__ = (
        CheckConstraint("octet_length(nonce) = 12", name="nonce"),
        CheckConstraint(PIN_CHECK, name="pin_code"),
        Index("uq_addresses_one_default", "user_id", unique=True, postgresql_where=text("is_default")),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), index=True)
    key_version: Mapped[int] = mapped_column(SmallInteger)
    ciphertext: Mapped[bytes] = mapped_column(LargeBinary)
    nonce: Mapped[bytes] = mapped_column(LargeBinary)
    pin_code: Mapped[str]
    city: Mapped[str]
    state_code: Mapped[str]
    is_default: Mapped[bool] = mapped_column(server_default=text("false"), default=False)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now(), onupdate=func.now())
