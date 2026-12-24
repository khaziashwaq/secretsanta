import re
from typing import Annotated
from urllib.parse import urlsplit

from pydantic import AfterValidator, BaseModel, Field

from app.core.catalog import GiftIdea, LongNote, ShortNote


def _link(value: str | None) -> str | None:
    """Shown as a link and never fetched by us. Only plain https addresses with a real host name."""
    value = (value or "").strip()
    if not value:
        return None
    if not re.match(r"[a-z][a-z0-9+.-]*:", value, re.IGNORECASE):
        value = f"https://{value}"
    problem = ValueError("Use a full web address that starts with https://.")
    try:
        parts = urlsplit(value)
        host, port = parts.hostname or "", parts.port
    except ValueError as exc:
        raise problem from exc
    if (
        parts.scheme != "https"
        or parts.username is not None
        or port not in (None, 443)
        or not re.fullmatch(r"([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]", host)
        or re.search(r"[\s<>\"\\\x00-\x1f\x7f]", value)
    ):
        raise problem
    if len(value) > 1000:
        raise ValueError("That link is too long.")
    return "https" + value[5:]


class GiftIdeaIn(BaseModel):
    title: GiftIdea
    url: Annotated[str | None, AfterValidator(_link)] = None
    note: ShortNote = ""


class GiftIdeaOut(BaseModel):
    title: str
    url: str | None
    note: str


class WishlistIn(BaseModel):
    items: Annotated[list[GiftIdeaIn], Field(max_length=5)]
    avoid: LongNote = ""
    note: LongNote = ""


class WishlistOut(BaseModel):
    items: list[GiftIdeaOut]
    avoid: str
    note: str
