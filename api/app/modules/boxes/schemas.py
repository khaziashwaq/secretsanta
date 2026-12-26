from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.core.catalog import City, ShortNote, StateCode


class BoxIn(BaseModel):
    photo: Annotated[str, Field(max_length=4_000_000)] | None = None  # base64; left out to keep the last one
    city: City
    state_code: StateCode
    clue: ShortNote = ""
    is_public: bool


class BoxOut(BaseModel):
    """For the person who packed it."""

    id: UUID
    city: str
    state_code: StateCode
    clue: str
    is_public: bool
    packed_at: datetime
    has_photo: bool


class WallBox(BaseModel):
    """What anyone may see. It names neither the packer nor the exchange, and not where it came from."""

    id: UUID
    clue: str
    arrived_at: datetime
    choices: list[StateCode]
    guesses: int


class WallPage(BaseModel):
    items: list[WallBox]
    next_cursor: str | None


class GuessIn(BaseModel):
    state_code: StateCode


class Answer(BaseModel):
    correct: bool
    city: str
    state_code: StateCode
    guesses: int
    right_guesses: int


class StateCount(BaseModel):
    state_code: StateCode
    boxes: int


class BoxMap(BaseModel):
    """How many boxes from each state have reached someone."""

    total: int
    states: list[StateCount]


class ReviewBox(BaseModel):
    action: Literal["approve", "send_back", "keep_private"]
