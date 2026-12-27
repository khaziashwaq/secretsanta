import logging
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import security
from app.core.config import get_settings
from app.core.errors import AppError
from app.modules.auth import repository as repo
from app.modules.auth.models import OneTimeToken, RefreshToken, User
from app.modules.auth.schemas import RegisterIn
from app.modules.boxes import service as boxes
from app.modules.clubs import service as clubs
from app.modules.exchanges import service as exchanges
from app.modules.matching import service as matching
from app.modules.notifications import email as mail
from app.modules.notifications import service as notifications
from app.modules.notifications.email import EmailSender
from app.modules.sending import service as sending
from app.modules.trust import service as trust
from app.modules.users import service as users
from app.modules.wishlists import service as wishlists

log = logging.getLogger("app.auth")

VERIFY_LIFETIME = timedelta(hours=24)
RESET_LIFETIME = timedelta(hours=1)

# Emails go out after the response, so their timing cannot reveal whether an account exists.
Defer = Callable[..., None]


@dataclass(frozen=True)
class IssuedSession:
    access_token: str
    expires_in: int
    refresh_token: str


def _now() -> datetime:
    return datetime.now(UTC)


def _issue_one_time(session: Session, user_id: UUID, purpose: str, lifetime: timedelta) -> str:
    raw, hashed = security.new_token()
    session.add(
        OneTimeToken(user_id=user_id, purpose=purpose, token_hash=hashed, expires_at=_now() + lifetime)
    )
    return raw


def _start_session(session: Session, user: User, family_id: UUID) -> IssuedSession:
    raw, hashed = security.new_token()
    expires = _now() + timedelta(days=get_settings().refresh_token_days)
    session.add(RefreshToken(user_id=user.id, family_id=family_id, token_hash=hashed, expires_at=expires))
    access, expires_in = security.issue_access_token(user.id, user.token_version)
    return IssuedSession(access, expires_in, raw)


def register(session: Session, data: RegisterIn, defer: Defer, sender: EmailSender) -> None:
    """Behaves the same whether or not the email is already registered."""
    password_hash = security.hash_password(data.password)
    existing = repo.user_by_email(session, data.email)
    if existing is None:
        user = User(
            email=data.email,
            password_hash=password_hash,
            adult_attested_at=_now(),
            terms_version=data.terms_version,
        )
        try:
            session.add(user)
            session.flush()
        except IntegrityError:  # the same person pressed the button twice
            session.rollback()
            return
        users.create_profile(session, user.id, data.display_name)
        token = _issue_one_time(session, user.id, "verify_email", VERIFY_LIFETIME)
        session.commit()
        defer(mail.send_verification, sender, user.email, token)
        return
    if existing.status == "active":
        # Never touch the existing password: whoever is typing has not proved they own the address.
        token = _issue_one_time(session, existing.id, "reset_password", RESET_LIFETIME)
        session.commit()
        defer(mail.send_already_registered, sender, existing.email, token)


def login(session: Session, email: str, password: str) -> IssuedSession:
    found = repo.user_by_email(session, email)
    if not security.verify_password(found.password_hash if found else None, password) or found is None:
        raise AppError(401, "wrong_credentials", "That email and password don't match.")
    checked_hash = found.password_hash
    user = repo.lock_user(session, found.id)
    if user is None or user.password_hash != checked_hash:  # changed while we were checking
        raise AppError(401, "wrong_credentials", "That email and password don't match.")
    if user.status == "suspended":
        raise AppError(403, "account_suspended", "This account is suspended. Contact support for help.")
    issued = _start_session(session, user, uuid4())
    session.commit()
    return issued


def refresh(session: Session, raw_token: str | None) -> IssuedSession:
    ended = AppError(401, "session_ended", "Please log in again.")
    if not raw_token:
        raise ended
    hashed = security.digest(raw_token)
    found = repo.refresh_token(session, hashed)
    if found is None:
        raise ended
    user = repo.lock_user(session, found.user_id)
    token = repo.refresh_token(session, hashed)  # read again now that we hold the lock
    now = _now()
    if (
        user is None
        or user.status != "active"
        or token is None
        or token.revoked_at
        or token.expires_at <= now
    ):
        raise ended
    if token.rotated_at is None:
        token.rotated_at = now
    elif now - token.rotated_at > timedelta(seconds=get_settings().refresh_grace_seconds):
        # An already-exchanged token came back, so a copy exists. End that login everywhere.
        repo.revoke_family(session, token.family_id, now)
        session.commit()
        log.warning("refresh token reused", extra={"user_id": user.id})
        raise AppError(401, "session_revoked", "For your safety we've signed you out. Please log in again.")
    issued = _start_session(session, user, token.family_id)
    session.commit()
    return issued


def logout(session: Session, raw_token: str | None) -> None:
    token = repo.refresh_token(session, security.digest(raw_token)) if raw_token else None
    if token:
        repo.lock_user(session, token.user_id)
        repo.revoke_family(session, token.family_id, _now())
        session.commit()


def _spend(session: Session, raw_token: str, purpose: str) -> User:
    hashed = security.digest(raw_token)
    found = repo.one_time_token(session, hashed, purpose)
    if found is None:
        raise AppError(410, "link_invalid", "This link isn't valid. Ask for a new one.")
    user = repo.lock_user(session, found.user_id)
    token = repo.one_time_token(session, hashed, purpose)
    if token is None or user is None or user.status != "active":
        raise AppError(410, "link_invalid", "This link isn't valid. Ask for a new one.")
    if token.used_at:
        raise AppError(410, "link_used", "This link has already been used.")
    if token.expires_at <= _now():
        raise AppError(410, "link_expired", "This link has expired. Ask for a new one.")
    token.used_at = _now()
    return user


def verify_email(session: Session, raw_token: str) -> None:
    user = _spend(session, raw_token, "verify_email")
    user.email_verified_at = user.email_verified_at or _now()
    session.commit()


def resend_verification(session: Session, email: str, defer: Defer, sender: EmailSender) -> None:
    user = repo.user_by_email(session, email)
    if user and user.status == "active" and user.email_verified_at is None:
        token = _issue_one_time(session, user.id, "verify_email", VERIFY_LIFETIME)
        session.commit()
        defer(mail.send_verification, sender, user.email, token)


def forgot_password(session: Session, email: str, defer: Defer, sender: EmailSender) -> None:
    user = repo.user_by_email(session, email)
    if user and user.status == "active":
        token = _issue_one_time(session, user.id, "reset_password", RESET_LIFETIME)
        session.commit()
        defer(mail.send_password_reset, sender, user.email, token)


def reset_password(session: Session, raw_token: str, password: str) -> None:
    password_hash = security.hash_password(password)
    user = _spend(session, raw_token, "reset_password")
    user.password_hash = password_hash
    user.email_verified_at = user.email_verified_at or _now()  # they opened a link sent to it
    user.token_version += 1
    repo.spend_reset_tokens(session, user.id, _now())
    repo.revoke_all(session, user.id, _now())
    session.commit()


def delete_account(session: Session, user_id: UUID, password: str) -> None:
    found = session.get(User, user_id)
    if found is None or not security.verify_password(found.password_hash, password):
        raise AppError(
            403, "wrong_password", "That password isn't right.", {"password": "That password isn't right."}
        )
    user = repo.lock_user(session, user_id)
    assert user is not None  # noqa: S101 - rows are never removed
    exchanges.leave_all(session, user_id)
    matching.erase_addresses(session, user_id=user_id)
    sending.erase(session, user_id)
    boxes.erase(session, user_id)
    clubs.erase(session, user_id)
    trust.erase(session, user_id)
    wishlists.erase(session, user_id)
    notifications.erase(session, user_id)
    users.erase_personal_data(session, user_id)
    repo.revoke_all(session, user_id, _now())
    user.email = f"deleted-{user_id}@deleted.invalid"
    user.password_hash = None
    user.status = "deleted"
    user.deleted_at = _now()
    user.token_version += 1
    session.commit()
