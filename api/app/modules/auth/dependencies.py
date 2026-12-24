from typing import Annotated

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.db import SessionDep
from app.core.errors import AppError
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
