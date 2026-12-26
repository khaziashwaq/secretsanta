import re
from datetime import datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel

from app.core.catalog import LongNote, StateCode

Carrier = Literal["india_post", "dtdc", "delhivery", "blue_dart", "other"]


def _tracking(value: str) -> str:
    value = re.sub(r"\s", "", value).upper()
    if not re.fullmatch(r"[A-Z0-9-]{6,40}", value):
        raise ValueError("Use the letters and numbers printed on your receipt.")
    return value


class SentIn(BaseModel):
    carrier: Carrier
    tracking_number: Annotated[str, AfterValidator(_tracking)]


class ReceivedIn(BaseModel):
    thank_you: LongNote = ""


class ProblemIn(BaseModel):
    kind: Literal["missing", "damaged", "unsafe"]
    details: LongNote = ""


class VolunteerIn(BaseModel):
    volunteer: bool


class ShipmentOut(BaseModel):
    """For the sender only."""

    carrier: Carrier
    tracking_number: str | None
    sent_at: datetime
    received_at: datetime | None
    thank_you: str


class Incoming(BaseModel):
    """For the recipient: no courier, tracking number or place, because any of them could name the Santa."""

    state: Literal["waiting", "sent", "received"]
    sent_at: datetime | None
    may_report_missing: bool
    problem_open: bool


class FullAddress(BaseModel):
    recipient_name: str
    phone: str
    line1: str
    line2: str | None = None
    landmark: str | None = None
    city: str
    state_code: StateCode
    pin_code: str
