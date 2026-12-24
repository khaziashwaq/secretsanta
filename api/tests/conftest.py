import os

os.environ["ENVIRONMENT"] = "test"
# Each parallel worker gets a database of its own.
_BASE_URL = os.environ.get("TEST_DATABASE_URL", "postgresql://postgres@localhost:5432/secretly_test")
_WORKER = os.environ.get("PYTEST_XDIST_WORKER", "")
os.environ["DATABASE_URL"] = f"{_BASE_URL}_{_WORKER}" if _WORKER else _BASE_URL

import re
from collections.abc import Callable, Iterator
from dataclasses import dataclass, field

import psycopg
import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from psycopg import sql
from sqlalchemy import text

from app.core.db import get_engine
from app.main import app
from app.modules.notifications.email import get_email_sender

PASSWORD = "a long enough password"


@pytest.fixture(scope="session")
def database() -> None:
    if _WORKER:
        name = os.environ["DATABASE_URL"].rsplit("/", 1)[1]
        with psycopg.connect(_BASE_URL, autocommit=True) as connection:
            if not connection.execute("SELECT 1 FROM pg_database WHERE datname = %s", [name]).fetchone():
                connection.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(name)))
    config = Config("alembic.ini")
    command.upgrade(config, "head")


@pytest.fixture
def db(database: None) -> Iterator[None]:
    yield
    with get_engine().begin() as connection:
        connection.execute(text("TRUNCATE users, rate_limits CASCADE"))


@dataclass
class Outbox:
    messages: list[dict[str, str]] = field(default_factory=list)

    def send(self, to: str, subject: str, text: str, html_body: str) -> None:
        self.messages.append({"to": to, "subject": subject, "text": text, "html": html_body})

    def token(self) -> str:
        match = re.search(r"#token=(\S+)", self.messages[-1]["text"])
        assert match
        return match[1]


@pytest.fixture
def outbox() -> Iterator[Outbox]:
    box = Outbox()
    app.dependency_overrides[get_email_sender] = lambda: box
    yield box
    app.dependency_overrides.clear()


@pytest.fixture
def client(db: None, outbox: Outbox) -> TestClient:
    return TestClient(app, base_url="http://testserver/api/v1/")


def signup_body(email: str = "asha@example.com", **changes: object) -> dict[str, object]:
    return {
        "email": email,
        "password": PASSWORD,
        "display_name": "Asha",
        "is_adult": True,
        "terms_version": "2026-12-draft",
        **changes,
    }


MakeUser = Callable[..., TestClient]


@pytest.fixture
def make_user(client: TestClient, outbox: Outbox) -> MakeUser:
    """Return a new client signed in as a new person."""

    def make(email: str = "asha@example.com", verified: bool = True) -> TestClient:
        person = TestClient(app, base_url="http://testserver/api/v1/")
        assert person.post("auth/register", json=signup_body(email)).status_code == 202
        if verified:
            assert person.post("auth/verify-email", json={"token": outbox.token()}).status_code == 204
        session = person.post("auth/login", json={"email": email, "password": PASSWORD})
        assert session.status_code == 200
        person.headers["Authorization"] = f"Bearer {session.json()['access_token']}"
        return person

    return make
