import re
from typing import Annotated, Self
from uuid import UUID

from pydantic import AfterValidator, BaseModel, Field, model_validator

from app.core.catalog import (
    AddressLine,
    AvatarKey,
    City,
    DisplayName,
    GiftCategory,
    IndianMobile,
    Interest,
    OptionalLine,
    PersonName,
    PinCode,
    StateCode,
)

RESERVED = {
    "admin", "administrator", "root", "support", "help", "secretly", "city_in_a_box", "cityinabox",
    "official", "staff", "team", "moderator", "mod", "security", "system", "me", "null", "undefined", "everyone",
}  # fmt: skip


def _username(value: str) -> str:
    value = value.strip().lower().removeprefix("@")
    if not re.fullmatch(r"[a-z0-9_]{3,24}", value):
        raise ValueError("Use 3 to 24 letters, numbers or underscores.")
    if value in RESERVED:
        raise ValueError("That username isn't available.")
    return value


Username = Annotated[str, AfterValidator(_username)]


class Person(BaseModel):
    username: str
    display_name: str
    avatar_key: AvatarKey


class PublicProfile(Person):
    """What anyone may see. Adding a field here publishes it."""

    city: str | None
    state_code: StateCode | None
    interests: list[Interest]


class Profile(PublicProfile):
    """A public profile with its record. Counts wait until an exchange is over, or they could name a sender."""

    boxes_sent: int
    boxes_missed: int


class Me(PublicProfile):
    id: UUID
    email: str
    email_verified: bool
    is_admin: bool
    pin_code: str | None
    liked_categories: list[GiftCategory]
    disliked_categories: list[GiftCategory]


class ProfileUpdate(BaseModel):
    """Only the fields that are sent are changed."""

    username: Username | None = None
    display_name: DisplayName | None = None
    avatar_key: AvatarKey | None = None
    city: City | None = None
    state_code: StateCode | None = None
    pin_code: PinCode | None = None
    interests: Annotated[list[Interest], Field(max_length=20)] | None = None
    liked_categories: Annotated[list[GiftCategory], Field(max_length=14)] | None = None
    disliked_categories: Annotated[list[GiftCategory], Field(max_length=14)] | None = None

    @model_validator(mode="after")
    def required_fields_stay_filled(self) -> Self:
        clearable = {"city", "state_code", "pin_code"}
        for name in self.model_fields_set - clearable:
            if getattr(self, name) is None:
                raise ValueError(f"{name} can't be empty.")
        return self


class AddressIn(BaseModel):
    recipient_name: PersonName
    phone: IndianMobile
    line1: AddressLine
    line2: OptionalLine = ""
    landmark: OptionalLine = ""
    city: City
    state_code: StateCode
    pin_code: PinCode
    is_default: bool = False


class AddressOut(AddressIn):
    id: UUID


class DeleteAccountIn(BaseModel):
    password: Annotated[str, Field(min_length=1, max_length=128)]
