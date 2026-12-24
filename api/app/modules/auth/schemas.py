from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, BeforeValidator, EmailStr, Field

from app.core.catalog import DisplayName


def _is_adult(value: bool) -> bool:
    if not value:
        raise ValueError("You need to be 18 or older to take part.")
    return value


Email = Annotated[EmailStr, BeforeValidator(lambda v: v.strip().lower() if isinstance(v, str) else v)]
NewPassword = Annotated[str, Field(min_length=10, max_length=128)]
AnyPassword = Annotated[str, Field(min_length=1, max_length=128)]
RawToken = Annotated[str, Field(min_length=20, max_length=100)]


class RegisterIn(BaseModel):
    email: Email
    password: NewPassword
    display_name: DisplayName
    is_adult: Annotated[bool, AfterValidator(_is_adult)]
    terms_version: Literal["2026-12-draft"]


class LoginIn(BaseModel):
    email: Email
    password: AnyPassword


class EmailIn(BaseModel):
    email: Email


class TokenIn(BaseModel):
    token: RawToken


class ResetPasswordIn(BaseModel):
    token: RawToken
    password: NewPassword


class SessionOut(BaseModel):
    access_token: str
    expires_in: int


class MessageOut(BaseModel):
    message: str
