import base64
from uuid import uuid4

import jwt
import pytest
from cryptography.exceptions import InvalidTag
from pydantic import TypeAdapter, ValidationError

from app.core import catalog, security
from app.core.config import DEV_JWT_SECRET, Settings
from app.core.crypto import AddressCipher

KEY = b"k" * 32
DATA = {"recipient_name": "आशा", "phone": "9876543210", "line1": "12 MG Road"}


class TestAddressCipher:
    def test_round_trip_and_fresh_nonce(self):
        cipher, a, u = AddressCipher({1: KEY}, 1), uuid4(), uuid4()
        first, second = cipher.encrypt(DATA, a, u), cipher.encrypt(DATA, a, u)
        assert cipher.decrypt(first, a, u) == DATA
        assert first.nonce != second.nonce and first.ciphertext != second.ciphertext

    def test_moving_to_another_row_or_owner_fails(self):
        cipher, a, u = AddressCipher({1: KEY}, 1), uuid4(), uuid4()
        sealed = cipher.encrypt(DATA, a, u)
        for row, owner in ((uuid4(), u), (a, uuid4())):
            with pytest.raises(InvalidTag):
                cipher.decrypt(sealed, row, owner)

    def test_old_key_version_still_opens_after_rotation(self):
        a, u = uuid4(), uuid4()
        sealed = AddressCipher({1: KEY}, 1).encrypt(DATA, a, u)
        rotated = AddressCipher({1: KEY, 2: b"n" * 32}, 2)
        assert rotated.decrypt(sealed, a, u) == DATA
        assert rotated.encrypt(DATA, a, u).key_version == 2


class TestTokens:
    def test_round_trip(self):
        user = uuid4()
        token, _ = security.issue_access_token(user, 3)
        assert security.read_access_token(token) == security.Claims(user, 3)

    @pytest.mark.parametrize(
        ("changes", "key", "algorithm"),
        [
            ({"exp": 1}, DEV_JWT_SECRET, "HS256"),
            ({"typ": "refresh"}, DEV_JWT_SECRET, "HS256"),
            ({}, "some-other-secret-that-is-long-enough", "HS256"),
            ({}, None, "none"),
        ],
        ids=["expired", "wrong type", "wrong key", "unsigned"],
    )
    def test_refuses(self, changes, key, algorithm):
        claims = {"sub": str(uuid4()), "ver": 1, "typ": "access", "exp": 9999999999, **changes}
        assert security.read_access_token(jwt.encode(claims, key, algorithm=algorithm)) is None

    def test_no_account_never_verifies(self):
        assert security.verify_password(None, "anything") is False


class TestSettings:
    def test_production_refuses_development_secrets(self):
        with pytest.raises(ValidationError) as caught:
            Settings(environment="production", _env_file=None)
        for name in ("JWT_SECRET", "PROXY_SECRET", "ADDRESS_KEYS", "RESEND_API_KEY", "WEB_ORIGIN"):
            assert name in str(caught.value)

    def test_production_starts_when_configured(self):
        Settings(
            environment="production",
            jwt_secret="x" * 40,
            proxy_secret="p" * 40,
            tick_secret="t" * 40,
            address_keys={1: base64.b64encode(b"r" * 32).decode()},
            resend_api_key="re_1",
            web_origin="https://secretly.example",
            _env_file=None,
        )

    def test_provider_urls_get_the_driver(self):
        url = Settings(database_url="postgres://u:p@h/d?sslmode=require", _env_file=None).sqlalchemy_url
        assert url == "postgresql+psycopg://u:p@h/d?sslmode=require"


def parse(kind, value):
    return TypeAdapter(kind).validate_python(value)


class TestInputCleaning:
    @pytest.mark.parametrize(
        "typed", ["9876543210", "+91 98765 43210", "098765 43210", "91-98765-43210", "0091 9876543210"]
    )
    def test_phone_formats(self, typed):
        assert parse(catalog.IndianMobile, typed) == "9876543210"

    @pytest.mark.parametrize("typed", ["1234567890", "98765", "+1 9876543210", "98765432101", "९८७६५४३२१०"])
    def test_phone_refusals(self, typed):
        with pytest.raises(ValidationError):
            parse(catalog.IndianMobile, typed)

    def test_phone_starting_with_91_is_not_truncated(self):
        assert parse(catalog.IndianMobile, "9198765432") == "9198765432"

    @pytest.mark.parametrize("name", ["आशा", "ஆஷா", "Asha K.", "क्‍ष", "Zoë 🎁"])
    def test_names_accepted(self, name):
        assert parse(catalog.DisplayName, name)

    @pytest.mark.parametrize("name", ["", "   ", "\u200b\u200b", "\u200d", "🎁", "x" * 41])
    def test_names_refused(self, name):
        with pytest.raises(ValidationError):
            parse(catalog.DisplayName, name)

    def test_text_direction_tricks_are_removed(self):
        assert parse(catalog.DisplayName, "Asha\u202e\n  Rao") == "Asha Rao"
