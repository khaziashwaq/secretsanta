"""Private links for members. The key is signed rather than stored, so any email can carry it again."""

import hashlib
import hmac
from uuid import UUID

from app.core.config import get_settings


def _sign(member_id: UUID) -> str:
    secret = get_settings().jwt_secret.get_secret_value().encode()
    return hmac.new(secret, b"club-member:" + member_id.bytes, hashlib.sha256).hexdigest()[:40]


def member_key(member_id: UUID) -> str:
    return f"{member_id.hex}.{_sign(member_id)}"


def read_member_key(key: str) -> UUID | None:
    head, _, signature = key.partition(".")
    try:
        member_id = UUID(hex=head)
    except ValueError:
        return None
    return member_id if hmac.compare_digest(signature.encode(), _sign(member_id).encode()) else None


def member_url(slug: str, member_id: UUID) -> str:
    # After '#', so browsers never send it to a server or in a referrer.
    return f"{get_settings().web_origin}/c/{slug}/member#token={member_key(member_id)}"
