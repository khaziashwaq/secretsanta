import re
from datetime import date, datetime
from typing import Annotated, Literal, Self
from urllib.parse import urlsplit
from uuid import UUID

from pydantic import AfterValidator, BaseModel, Field, model_validator

from app.core.catalog import (
    AddressLine,
    City,
    Description,
    ExchangeName,
    GiftIdea,
    IndianMobile,
    LongNote,
    OptionalLine,
    PersonName,
    PinCode,
    ShortNote,
    StateCode,
)
from app.modules.auth.schemas import Email

ClubColor = Literal["forest", "berry", "gold", "ink", "plum"]
MemberStatus = Literal["active", "paused", "cancelled"]
PostKind = Literal["reveal", "item", "closing_soon", "last_day", "posting"]
RESERVED = {"admin", "api", "new", "help", "support", "about", "postday", "official", "razorpay"}


def _slug(value: str) -> str:
    value = value.strip().lower()
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,28}[a-z0-9]", value):
        raise ValueError("Use 3 to 30 letters, numbers or hyphens.")
    if value in RESERVED:
        raise ValueError("That link isn't available.")
    return value


def _razorpay(value: str) -> str:
    """Members are sent here to pay, so nothing but Razorpay's own addresses is allowed."""
    problem = "Paste a Razorpay link, like https://rzp.io/rzp/your-club."
    value = value.strip()
    if len(value) > 300 or re.search(r"[\s\\]", value):
        raise ValueError(problem)
    try:
        url = urlsplit(value)
        port = url.port
    except ValueError:
        raise ValueError(problem) from None
    host = url.hostname or ""
    known = host in ("rzp.io", "razorpay.me", "razorpay.com") or host.endswith(".razorpay.com")
    if url.scheme != "https" or not known or port or "@" in url.netloc or len(url.path) < 2:
        raise ValueError(problem)
    return value


def _instagram(value: str) -> str:
    value = re.sub(r"^(https?://)?(www\.)?instagram\.com/", "", value.strip()).split("?")[0].strip("/@ ")
    if value and not re.fullmatch(r"[A-Za-z0-9._]{1,30}", value):
        raise ValueError("Enter an Instagram username.")
    return value.lower()


class ClubIn(BaseModel):
    slug: Annotated[str, AfterValidator(_slug)]
    name: ExchangeName
    tagline: OptionalLine = ""
    about: Description = ""
    price_paise: Annotated[int, Field(ge=100, le=10_000_000)]
    price_note: OptionalLine = ""
    payment_url: Annotated[str, AfterValidator(_razorpay)]
    instagram: Annotated[str, AfterValidator(_instagram)] = ""
    color: ClubColor = "forest"
    refund_policy: LongNote = ""
    lost_policy: LongNote = ""
    wait_days: Annotated[int, Field(ge=5, le=60)] = 21
    accepting: bool = True
    reminders: bool = True


class MyClub(ClubIn):
    is_hidden: bool
    active_members: int


class ClubBoxIn(BaseModel):
    title: ExchangeName
    description: Description = ""
    items: Annotated[list[GiftIdea], Field(max_length=15)] = []
    closes_on: date
    posts_on: date

    @model_validator(mode="after")
    def in_order(self) -> Self:
        if self.posts_on <= self.closes_on:
            raise ValueError("The posting day has to be after orders close.")
        return self


class PhotoOut(BaseModel):
    id: UUID
    caption: str


class PublicBox(BaseModel):
    """What anyone may see of a box. Adding a field here publishes it."""

    id: UUID
    title: str
    description: str
    items: list[str]
    closes_on: date
    posts_on: date
    photos: list[PhotoOut]


class PublicClub(BaseModel):
    """What anyone may see of a club. Adding a field here publishes it."""

    slug: str
    name: str
    tagline: str
    about: str
    price_paise: int
    price_note: str
    instagram: str
    color: ClubColor
    refund_policy: str
    lost_policy: str
    wait_days: int
    accepting: bool
    current: PublicBox | None
    past: list[PublicBox]


class MyBox(PublicBox):
    state: Literal["upcoming", "current", "past"]
    paid: int
    posted: int
    lost: int


class ClubPhotoIn(BaseModel):
    photo: Annotated[str, Field(max_length=8_000_000)]
    caption: OptionalLine = ""


class ClubAddress(BaseModel):
    recipient_name: PersonName
    phone: IndianMobile
    line1: AddressLine
    line2: OptionalLine = ""
    landmark: OptionalLine = ""
    city: City
    state_code: StateCode
    pin_code: PinCode


class JoinIn(ClubAddress):
    email: Email


class JoinOut(BaseModel):
    payment_url: str


class LinkIn(BaseModel):
    email: Email


class MemberParcel(BaseModel):
    box_id: UUID
    title: str
    posted_at: datetime | None
    tracking: str
    can_report: bool
    report_from: date | None
    lost_at: datetime | None
    sorted_at: datetime | None


class Membership(BaseModel):
    """What a private link opens. Shows only where mail goes, in case the link is ever passed on."""

    club_slug: str
    club_name: str
    status: MemberStatus
    going_to: str | None
    payment_url: str
    parcels: list[MemberParcel]


class StatusIn(BaseModel):
    status: MemberStatus


class LostIn(BaseModel):
    note: ShortNote = ""


class ClubMemberOut(BaseModel):
    id: UUID
    name: str
    email: str
    city: str
    status: MemberStatus
    joined_at: datetime
    boxes_paid: int


class PostingRow(BaseModel):
    member_id: UUID
    name: str
    city: str
    email: str
    status: MemberStatus
    paid: bool
    posted_at: datetime | None
    tracking: str
    lost_at: datetime | None
    lost_note: str
    sorted_at: datetime | None
    address: ClubAddress | None  # only for paid parcels


class Posting(BaseModel):
    box: MyBox
    rows: list[PostingRow]


class ParcelsIn(BaseModel):
    member_ids: Annotated[list[UUID], Field(min_length=1, max_length=1000)]
    action: Literal["paid", "unpaid", "posted", "unposted", "sorted"]


class TrackingIn(BaseModel):
    tracking: Annotated[str, Field(max_length=60, pattern=r"^[A-Za-z0-9 \-/]*$")]


class PlannedPost(BaseModel):
    key: str
    kind: PostKind
    day: date
    title: str
    caption: str
    photo_id: UUID | None


class ContentKit(BaseModel):
    club: PublicClub
    box: MyBox
    posts: list[PlannedPost]
    shots: list[str]
