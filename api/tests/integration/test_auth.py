from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.core.db import get_engine
from app.main import app
from tests.conftest import PASSWORD, signup_body

COOKIE = "secretly_refresh"


def run(sql: str, **params: object) -> None:
    with get_engine().begin() as connection:
        connection.execute(text(sql), params)


def code(response) -> str:
    return response.json()["error"]["code"]


def refresh_with(token: str):
    return TestClient(app, base_url="http://testserver/api/v1/").post(
        "auth/refresh", headers={"Cookie": f"{COOKIE}={token}"}
    )


class TestRegister:
    def test_new_and_existing_emails_look_the_same(self, client, outbox):
        first = client.post("auth/register", json=signup_body())
        again = client.post("auth/register", json=signup_body())
        assert (first.status_code, first.json()) == (again.status_code, again.json()) == (202, first.json())
        assert [m["subject"] for m in outbox.messages] == [
            "Confirm your email",
            "You already have an account",
        ]

    def test_registering_again_never_changes_the_password(self, client):
        client.post("auth/register", json=signup_body())
        client.post("auth/register", json=signup_body(password="an attacker password"))
        login = {"email": "asha@example.com", "password": "an attacker password"}
        assert client.post("auth/login", json=login).status_code == 401

    def test_under_18_is_refused(self, client):
        response = client.post("auth/register", json=signup_body(is_adult=False))
        assert response.json()["error"]["fields"]["is_adult"] == "You need to be 18 or older to take part."

    def test_double_click_creates_one_account(self, client):
        with ThreadPoolExecutor(5) as pool:
            codes = pool.map(lambda _: client.post("auth/register", json=signup_body()).status_code, range(5))
        assert set(codes) == {202}
        with get_engine().connect() as connection:
            assert connection.scalar(text("SELECT count(*) FROM users")) == 1

    def test_email_capitals_and_spaces_do_not_matter(self, client):
        client.post("auth/register", json=signup_body("  Asha@Example.com "))
        login = {"email": "ASHA@example.com", "password": PASSWORD}
        assert client.post("auth/login", json=login).status_code == 200


class TestLogin:
    def test_wrong_password_and_unknown_email_are_identical(self, client):
        client.post("auth/register", json=signup_body())
        wrong = client.post("auth/login", json={"email": "asha@example.com", "password": "nope"})
        unknown = client.post("auth/login", json={"email": "who@example.com", "password": "nope"})
        assert wrong.status_code == unknown.status_code == 401
        assert wrong.json()["error"]["message"] == unknown.json()["error"]["message"]

    def test_cookie_is_protected(self, client):
        client.post("auth/register", json=signup_body())
        login = client.post("auth/login", json={"email": "asha@example.com", "password": PASSWORD})
        cookie = login.headers["set-cookie"]
        assert "HttpOnly" in cookie and "SameSite=lax" in cookie and "Path=/api/v1/auth" in cookie
        assert login.cookies[COOKIE] not in login.text

    def test_too_many_attempts(self, client):
        body = {"email": "asha@example.com", "password": "nope"}
        responses = [client.post("auth/login", json=body) for _ in range(11)]
        assert code(responses[-1]) == "too_many_attempts" and int(responses[-1].headers["retry-after"]) > 0

    def test_suspension_ends_access_immediately(self, make_user):
        person = make_user()
        run("UPDATE users SET status = 'suspended'")
        assert person.get("users/me").status_code == 401
        assert person.post("auth/refresh").status_code == 401
        assert code(person.post("auth/login", json={"email": "asha@example.com", "password": PASSWORD})) == (
            "account_suspended"
        )


class TestRefresh:
    def test_rotates(self, make_user):
        person = make_user()
        old = person.cookies[COOKIE]
        response = person.post("auth/refresh")
        assert response.status_code == 200 and person.cookies[COOKIE] != old

    def test_reuse_after_the_grace_period_ends_the_whole_login(self, make_user):
        person = make_user()
        stolen = person.cookies[COOKIE]
        person.post("auth/refresh")
        run("UPDATE refresh_tokens SET rotated_at = rotated_at - interval '1 minute'")
        assert code(refresh_with(stolen)) == "session_revoked"
        assert code(refresh_with(person.cookies[COOKIE])) == "session_ended"

    def test_two_tabs_at_once_both_stay_signed_in(self, make_user):
        token = make_user().cookies[COOKIE]
        with ThreadPoolExecutor(6) as pool:
            responses = list(pool.map(lambda _: refresh_with(token), range(6)))
        assert [r.status_code for r in responses] == [200] * 6
        assert all(refresh_with(r.cookies[COOKIE]).status_code == 200 for r in responses)

    def test_logout_beats_the_grace_period(self, make_user):
        person = make_user()
        old = person.cookies[COOKIE]
        person.post("auth/refresh")
        assert person.post("auth/logout").status_code == 204
        assert refresh_with(old).status_code == 401

    def test_missing_expired_or_unknown(self, make_user):
        token = make_user().cookies[COOKIE]
        run("UPDATE refresh_tokens SET expires_at = now()")
        assert {refresh_with(t).status_code for t in (token, "unknown", "")} == {401}


class TestEmailLinks:
    def test_verify_then_open_again(self, client, outbox, make_user):
        person = make_user(verified=False)
        token = outbox.token()
        assert person.get("users/me").json()["email_verified"] is False
        assert client.post("auth/verify-email", json={"token": token}).status_code == 204
        assert person.get("users/me").json()["email_verified"] is True
        assert code(client.post("auth/verify-email", json={"token": token})) == "link_used"

    def test_expired_and_invalid(self, client, outbox):
        client.post("auth/register", json=signup_body())
        run("UPDATE one_time_tokens SET expires_at = now()")
        assert code(client.post("auth/verify-email", json={"token": outbox.token()})) == "link_expired"
        assert code(client.post("auth/verify-email", json={"token": "x" * 43})) == "link_invalid"

    def test_a_verification_link_cannot_reset_a_password(self, client, outbox):
        client.post("auth/register", json=signup_body())
        body = {"token": outbox.token(), "password": "another long password"}
        assert code(client.post("auth/reset-password", json=body)) == "link_invalid"

    def test_token_stays_out_of_request_urls(self, client, outbox):
        client.post("auth/register", json=signup_body())
        assert "/verify-email#token=" in outbox.messages[0]["text"]

    @pytest.mark.parametrize("path", ["auth/forgot-password", "auth/resend-verification"])
    def test_unknown_email_gets_the_same_answer_and_no_mail(self, client, outbox, path):
        client.post("auth/register", json=signup_body())
        known = client.post(path, json={"email": "asha@example.com"})
        sent = len(outbox.messages)
        unknown = client.post(path, json={"email": "who@example.com"})
        assert (known.status_code, known.json()) == (unknown.status_code, unknown.json())
        assert len(outbox.messages) == sent == 2

    def test_mail_failure_does_not_fail_the_request(self, client, outbox, monkeypatch, capsys):
        def fail(*_: str) -> None:
            raise RuntimeError("asha@example.com bounced")

        monkeypatch.setattr(outbox, "send", fail)
        assert client.post("auth/register", json=signup_body()).status_code == 202
        out = capsys.readouterr().out
        assert "email failed" in out and "asha@example.com" not in out


def test_reset_changes_password_and_ends_every_session(client, outbox, make_user):
    person = make_user(verified=False)
    client.post("auth/forgot-password", json={"email": "asha@example.com"})
    spare = outbox.token()
    client.post("auth/forgot-password", json={"email": "asha@example.com"})
    body = {"token": outbox.token(), "password": "my brand new password"}
    assert client.post("auth/reset-password", json=body).status_code == 204

    assert person.get("users/me").status_code == 401  # the access token had minutes left
    assert person.post("auth/refresh").status_code == 401
    assert code(client.post("auth/reset-password", json={**body, "token": spare})) == "link_used"
    old = client.post("auth/login", json={"email": "asha@example.com", "password": PASSWORD})
    new = client.post("auth/login", json={"email": "asha@example.com", "password": "my brand new password"})
    assert (old.status_code, new.status_code) == (401, 200)
    me = client.get("users/me", headers={"Authorization": f"Bearer {new.json()['access_token']}"})
    assert me.json()["email_verified"] is True


def test_google_is_not_switched_on(client):
    assert code(client.get("auth/google/start")) == "google_not_configured"
