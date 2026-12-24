from datetime import datetime
from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.modules.auth.models import OneTimeToken, RefreshToken, User


def user_by_email(session: Session, email: str) -> User | None:
    return session.scalar(select(User).where(User.email == email))


def lock_user(session: Session, user_id: UUID) -> User | None:
    """Everything that changes a person's sessions takes this lock first, so the changes happen in turn.

    The key_share strength still lets other transactions refer to the person, as matching does.
    """
    return session.scalar(
        select(User)
        .where(User.id == user_id)
        .with_for_update(key_share=True)
        .execution_options(populate_existing=True)
    )


def refresh_token(session: Session, token_hash: bytes) -> RefreshToken | None:
    return session.scalar(
        select(RefreshToken)
        .where(RefreshToken.token_hash == token_hash)
        .execution_options(populate_existing=True)
    )


def one_time_token(session: Session, token_hash: bytes, purpose: str) -> OneTimeToken | None:
    return session.scalar(
        select(OneTimeToken)
        .where(OneTimeToken.token_hash == token_hash, OneTimeToken.purpose == purpose)
        .execution_options(populate_existing=True)
    )


def revoke_family(session: Session, family_id: UUID, now: datetime) -> None:
    session.execute(
        update(RefreshToken)
        .where(RefreshToken.family_id == family_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=now)
    )


def revoke_all(session: Session, user_id: UUID, now: datetime) -> None:
    session.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=now)
    )


def spend_reset_tokens(session: Session, user_id: UUID, now: datetime) -> None:
    session.execute(
        update(OneTimeToken)
        .where(
            OneTimeToken.user_id == user_id,
            OneTimeToken.purpose == "reset_password",
            OneTimeToken.used_at.is_(None),
        )
        .values(used_at=now)
    )
