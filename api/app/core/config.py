import base64
from functools import lru_cache
from typing import Annotated, Literal, Self

from pydantic import AfterValidator, Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.core.razorpay import razorpay_link

DEV_JWT_SECRET = "development-only-secret-never-use-in-production"
DEV_PROXY_SECRET = "development-proxy-secret"
DEV_TICK_SECRET = "development-tick-secret"
DEV_ADDRESS_KEY = base64.b64encode(b"development-only-32-byte-key-!!!").decode()


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    environment: Literal["development", "test", "production"] = "development"
    brand_name: str = "City in a Box"
    web_origin: str = "http://localhost:3000"
    database_url: str = "postgresql+psycopg://postgres@localhost:5432/secretly"

    jwt_secret: SecretStr = SecretStr(DEV_JWT_SECRET)
    proxy_secret: SecretStr = SecretStr(DEV_PROXY_SECRET)
    # Sent by the scheduler that applies deadlines.
    tick_secret: SecretStr = SecretStr(DEV_TICK_SECRET)
    # Version to base64 key, e.g. {"1": "..."}. Keep old versions until every row is re-encrypted.
    address_keys: dict[int, SecretStr] = Field(default_factory=lambda: {1: SecretStr(DEV_ADDRESS_KEY)})
    address_key_version: int = 1

    access_token_minutes: int = 15
    refresh_token_days: int = 30
    refresh_grace_seconds: int = 10

    resend_api_key: SecretStr | None = None
    email_from: str = "Secretly <hello@example.com>"
    dev_mailbox_dir: str = ".dev-mailbox"

    # Where mail clubs pay us. Until it's set, no club is asked to.
    plan_payment_url: Annotated[
        str | None, AfterValidator(lambda link: razorpay_link(link) if link else None)
    ] = None

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @property
    def sqlalchemy_url(self) -> str:
        """Neon and Render hand out postgres:// URLs; SQLAlchemy needs the driver named."""
        for prefix in ("postgres://", "postgresql://"):
            if self.database_url.startswith(prefix):
                return "postgresql+psycopg://" + self.database_url.removeprefix(prefix)
        return self.database_url

    @model_validator(mode="after")
    def check_secrets(self) -> Self:
        for version, key in self.address_keys.items():
            if len(base64.b64decode(key.get_secret_value())) != 32:
                raise ValueError(f"ADDRESS_KEYS version {version} must be 32 bytes, base64 encoded")
        if self.address_key_version not in self.address_keys:
            raise ValueError("ADDRESS_KEY_VERSION has no matching entry in ADDRESS_KEYS")
        if self.is_production:
            problems = []
            if (
                len(self.jwt_secret.get_secret_value()) < 32
                or self.jwt_secret.get_secret_value() == DEV_JWT_SECRET
            ):
                problems.append("JWT_SECRET")
            if self.proxy_secret.get_secret_value() == DEV_PROXY_SECRET:
                problems.append("PROXY_SECRET")
            if (
                len(self.tick_secret.get_secret_value()) < 32
                or self.tick_secret.get_secret_value() == DEV_TICK_SECRET
            ):
                problems.append("TICK_SECRET")
            if any(k.get_secret_value() == DEV_ADDRESS_KEY for k in self.address_keys.values()):
                problems.append("ADDRESS_KEYS")
            if self.resend_api_key is None:
                problems.append("RESEND_API_KEY")
            if not self.web_origin.startswith("https://"):
                problems.append("WEB_ORIGIN (must be https)")
            if problems:
                raise ValueError("Set these before running in production: " + ", ".join(problems))
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
