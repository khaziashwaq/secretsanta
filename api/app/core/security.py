import hashlib
import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from uuid import UUID

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from app.core.config import get_settings

# 19 MiB and two passes: OWASP's minimum for Argon2id, chosen to fit a 512 MB server.
_hasher = PasswordHasher(memory_cost=19456, time_cost=2, parallelism=1)
_DECOY = _hasher.hash(secrets.token_hex(16))


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(stored: str | None, password: str) -> bool:
    """Do the same amount of work when there is no account, so timing says nothing."""
    try:
        return _hasher.verify(stored or _DECOY, password) and stored is not None
    except (VerificationError, InvalidHashError):
        return False


def digest(raw_token: str) -> bytes:
    return hashlib.sha256(raw_token.encode()).digest()


def new_token() -> tuple[str, bytes]:
    raw = secrets.token_urlsafe(32)
    return raw, digest(raw)


@dataclass(frozen=True)
class Claims:
    user_id: UUID
    version: int


def issue_access_token(user_id: UUID, version: int) -> tuple[str, int]:
    settings = get_settings()
    lifetime = timedelta(minutes=settings.access_token_minutes)
    now = datetime.now(UTC)
    claims = {"sub": str(user_id), "ver": version, "typ": "access", "iat": now, "exp": now + lifetime}
    token = jwt.encode(claims, settings.jwt_secret.get_secret_value(), algorithm="HS256")
    return token, int(lifetime.total_seconds())


def read_access_token(token: str) -> Claims | None:
    try:
        claims = jwt.decode(
            token,
            get_settings().jwt_secret.get_secret_value(),
            algorithms=["HS256"],
            options={"require": ["sub", "ver", "typ", "exp"]},
        )
        if claims["typ"] != "access":
            return None
        return Claims(UUID(claims["sub"]), int(claims["ver"]))
    except (jwt.PyJWTError, ValueError):
        return None
