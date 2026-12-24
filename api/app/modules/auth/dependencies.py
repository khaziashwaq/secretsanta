from typing import Annotated

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.db import SessionDep
from app.core.errors import AppError, not_found
from app.core.security import read_access_token
from app.modules.auth.models import User

_bearer = HTTPBearer(auto_error=False)


def current_user(
    session: SessionDep, credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]
) -> User:
    claims = read_access_token(credentials.credentials) if credentials else None
    user = session.get(User, claims.user_id) if claims else None
    if claims is None or user is None or user.status != "active" or user.token_version != claims.version:
        raise AppError(401, "not_signed_in", "Please log in.", headers={"WWW-Authenticate": "Bearer"})
    return user


CurrentUser = Annotated[User, Depends(current_user)]


def optional_user(
    session: SessionDep, credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]
) -> User | None:
    """For pages anyone may see. An expired token is still refused, so the client knows to renew it."""
    return current_user(session, credentials) if credentials else None


def verified_user(user: CurrentUser) -> User:
    if user.email_verified_at is None:
        raise AppError(403, "email_not_verified", "Confirm your email first.")
    return user


def admin_user(user: CurrentUser) -> User:
    if user.role != "admin":
        raise not_found()
    return user


AdminUser = Annotated[User, Depends(admin_user)]
OptionalUser = Annotated[User | None, Depends(optional_user)]
VerifiedUser = Annotated[User, Depends(verified_user)]
