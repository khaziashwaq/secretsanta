"""Blocking. The blocked person is never told, and the answer never hints at who was matched to whom."""

from uuid import UUID

from sqlalchemy import delete, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.errors import AppError, not_found
from app.modules.matching import service as matching
from app.modules.trust.models import UserBlock
from app.modules.users import service as users
from app.modules.users.models import UserProfile
from app.modules.users.schemas import Person


def _find(session: Session, username: str) -> UUID:
    user_id = session.scalar(select(UserProfile.user_id).where(UserProfile.username == username.lower()))
    if user_id is None:
        raise not_found("We couldn't find that person.")
    return user_id


def block(session: Session, user_id: UUID, username: str) -> None:
    other = _find(session, username)
    if other == user_id:
        raise AppError(422, "invalid_input", "You can't block yourself.")
    # Both people, in a fixed order, so two people blocking each other at once can't deadlock.
    for person in sorted((user_id, other)):
        users.hold_account(session, person)
    session.execute(insert(UserBlock).values(blocker_id=user_id, blocked_id=other).on_conflict_do_nothing())
    matching.separate(session, user_id, other)
    session.commit()


def unblock(session: Session, user_id: UUID, username: str) -> None:
    session.execute(
        delete(UserBlock).where(
            UserBlock.blocker_id == user_id, UserBlock.blocked_id == _find(session, username)
        )
    )
    session.commit()


def list_blocked(session: Session, user_id: UUID) -> list[Person]:
    rows = session.scalars(
        select(UserProfile)
        .join(UserBlock, UserBlock.blocked_id == UserProfile.user_id)
        .where(UserBlock.blocker_id == user_id)
        .order_by(UserBlock.created_at.desc())
    )
    return [Person.model_validate(row, from_attributes=True) for row in rows]


def erase(session: Session, user_id: UUID) -> None:
    session.execute(
        delete(UserBlock).where(or_(UserBlock.blocker_id == user_id, UserBlock.blocked_id == user_id))
    )
