from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import AfterValidator, BaseModel, Field

from app.core.catalog import StateCode, clean_text
from app.modules.exchanges.schemas import Status
from app.modules.users.schemas import Person

Reason = Annotated[str, AfterValidator(clean_text), Field(min_length=5, max_length=500)]


class ReportIn(BaseModel):
    """About a person or an exchange, never both."""

    username: str | None = None
    exchange_slug: str | None = None
    details: Annotated[str, AfterValidator(clean_text), Field(min_length=10, max_length=1000)]


class ReportOut(BaseModel):
    id: UUID
    reporter: Person | None
    person: Person | None
    exchange_name: str | None
    exchange_slug: str | None
    details: str
    created_at: datetime


class ProblemOut(BaseModel):
    id: UUID
    kind: Literal["missing", "damaged", "unsafe", "no_santa"]
    person: Person | None
    exchange_name: str
    exchange_slug: str
    details: str
    created_at: datetime


class BoxToCheck(BaseModel):
    id: UUID
    person: Person | None
    exchange_name: str
    exchange_slug: str
    city: str
    state_code: StateCode
    clue: str
    is_public: bool
    can_send_back: bool
    packed_at: datetime


class ExchangeRow(BaseModel):
    name: str
    slug: str
    status: Status
    is_private: bool
    people: int
    gifts_sent: int
    gifts_received: int
    failed_matches: int


class AuditRow(BaseModel):
    who: str
    action: str
    reason: str
    created_at: datetime


class Overview(BaseModel):
    members: int
    new_members_this_week: int
    gifts_sent: int
    gifts_received: int
    emails_waiting: int
    emails_failed: int
    reports: list[ReportOut]
    problems: list[ProblemOut]
    boxes: list[BoxToCheck]
    exchanges: list[ExchangeRow]
    audit: list[AuditRow]


class ResolveReport(BaseModel):
    action: Literal["close", "suspend_person", "cancel_exchange"]
    reason: Reason


class ResolveProblem(BaseModel):
    action: Literal["close", "find_backup"]
    reason: Reason
