from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import CheckConstraint, ForeignKey, Index, LargeBinary, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class Box(Base):
    """A box someone has packed before they are matched. It belongs to one membership of one exchange."""

    __tablename__ = "boxes"
    __table_args__ = (
        CheckConstraint("review IN ('pending','approved','declined')", name="review"),
        CheckConstraint("right_guesses BETWEEN 0 AND guesses", name="guesses"),
        CheckConstraint("char_length(city) BETWEEN 2 AND 60", name="city"),
        CheckConstraint("char_length(clue) <= 200", name="clue"),
        Index("ix_boxes_pending", "packed_at", postgresql_where=text("review = 'pending'")),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    member_id: Mapped[UUID] = mapped_column(ForeignKey("exchange_members.id"), unique=True)
    # Erased once nobody needs it any more, while the row keeps the map's count right.
    photo: Mapped[bytes | None] = mapped_column(LargeBinary, deferred=True)
    city: Mapped[str]
    state_code: Mapped[str]
    clue: Mapped[str] = mapped_column(server_default="", default="")
    is_public: Mapped[bool]  # the packer's own choice
    review: Mapped[str] = mapped_column(server_default="pending", default="pending")
    guesses: Mapped[int] = mapped_column(server_default="0", default=0)
    right_guesses: Mapped[int] = mapped_column(server_default="0", default=0)
    packed_at: Mapped[datetime] = mapped_column(server_default=func.now())
