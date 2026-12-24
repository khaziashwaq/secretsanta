from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.core.config import DEV_PROXY_SECRET
from app.core.db import get_engine, get_session_factory
from app.core.errors import AppError
from app.core.ratelimit import enforce
from app.main import app, create_app


def test_health(client):
    response = client.get("health")
    assert response.json() == {"status": "ok"}
    assert response.headers["x-request-id"] and response.headers["cache-control"] == "no-store"


def test_unknown_page_uses_the_error_envelope(client):
    error = client.get("nowhere").json()["error"]
    assert error["code"] == "not_found" and error["request_id"]


def test_validation_errors_never_echo_input(client):
    response = client.post("auth/register", json={"email": "nope", "password": "hunter2"})
    assert response.status_code == 422
    assert "hunter2" not in response.text and "nope" not in response.text
    fields = response.json()["error"]["fields"]
    assert (
        fields["password"] == "Use at least 10 characters." and fields["display_name"] == "This is required."
    )


def test_crash_is_reported_without_details(db, capsys):
    broken = create_app()

    @broken.get("/boom")
    def boom() -> None:
        raise RuntimeError("secret detail")

    response = TestClient(broken, raise_server_exceptions=False).get("/boom")
    assert response.status_code == 500 and response.json()["error"]["code"] == "server_error"
    assert "secret detail" not in response.text + capsys.readouterr().out


def test_logs_hold_route_templates_not_values(client, capsys):
    client.get("users/very_private_name")
    out = capsys.readouterr().out
    assert "/users/{username}" in out and "very_private_name" not in out


def test_rate_limit_is_exact_under_concurrency(db):
    def hit(_: int) -> bool:
        try:
            enforce(get_session_factory(), "test:someone", 10, timedelta(days=1))
            return True
        except AppError:
            return False

    with ThreadPoolExecutor(20) as pool:
        assert sum(pool.map(hit, range(40))) == 10


def test_client_ip_needs_the_proxy_secret(client):
    body = {"email": "a@example.com", "password": "whatever"}

    def attempts(headers) -> list[int]:
        return [
            client.post(
                "auth/login", json=body, headers={**headers, "X-Client-IP": f"10.0.0.{i}"}
            ).status_code
            for i in range(11)
        ]

    assert attempts({"X-Proxy-Secret": "guess"})[-1] == 429  # all counted as one visitor
    assert attempts({"X-Proxy-Secret": DEV_PROXY_SECRET})[-1] == 401  # eleven different visitors


def test_migrations_match_models_and_reverse(db):
    config = Config("alembic.ini")
    command.check(config)
    command.downgrade(config, "base")
    with get_engine().connect() as connection:
        left = connection.scalars(text("SELECT tablename FROM pg_tables WHERE schemaname='public'")).all()
    assert left == ["alembic_version"]
    command.upgrade(config, "head")


def test_openapi_is_complete():
    paths = app.openapi()["paths"]
    assert {"/api/v1/auth/refresh", "/api/v1/users/me/addresses"} <= set(paths)
