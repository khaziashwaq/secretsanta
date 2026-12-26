from concurrent.futures import ThreadPoolExecutor

import pytest
from sqlalchemy import text

from app.core.db import get_engine
from tests.conftest import PASSWORD

ADDRESS = {
    "recipient_name": "Asha Rao",
    "phone": "+91 98765 43210",
    "line1": "12 MG Road",
    "city": "Bengaluru",
    "state_code": "KA",
    "pin_code": "560 001",
}


def username(person) -> str:
    return person.get("users/me").json()["username"]


class TestProfile:
    def test_public_view_has_only_public_fields(self, client, make_user):
        person = make_user()
        person.patch("users/me", json={"city": "Bengaluru", "state_code": "KA", "pin_code": "560001"})
        person.post("users/me/addresses", json=ADDRESS)
        response = client.get(f"users/{username(person)}")
        assert set(response.json()) == {
            "username", "display_name", "avatar_key", "city", "state_code", "interests",
            "boxes_sent", "boxes_missed",
        }  # fmt: skip
        for private in ("560001", "asha@example.com", "9876543210", "MG Road"):
            assert private not in response.text

    def test_unverified_people_are_not_visible(self, client, make_user):
        assert client.get(f"users/{username(make_user(verified=False))}").status_code == 404

    def test_partial_update_keeps_the_rest(self, make_user):
        person = make_user()
        person.patch("users/me", json={"city": "Pune", "interests": ["reading"]})
        body = person.patch("users/me", json={"display_name": "आशा"}).json()
        assert (body["display_name"], body["city"], body["interests"]) == ("आशा", "Pune", ["reading"])
        assert person.patch("users/me", json={"city": None}).json()["city"] is None

    @pytest.mark.parametrize(
        "bad",
        [
            {"username": "admin"},
            {"username": "no spaces"},
            {"username": None},
            {"display_name": "\u200b"},
            {"pin_code": "012345"},
            {"interests": ["mischief"]},
            {"liked_categories": ["books"], "disliked_categories": ["books"]},
        ],
    )
    def test_refuses(self, make_user, bad):
        assert make_user().patch("users/me", json=bad).status_code == 422

    def test_username_is_unique_whatever_the_capitals(self, make_user):
        first, second = make_user(), make_user("ravi@example.com")
        assert first.patch("users/me", json={"username": "Marigold"}).json()["username"] == "marigold"
        response = second.patch("users/me", json={"username": "MARIGOLD"})
        assert response.status_code == 409 and response.json()["error"]["code"] == "username_taken"

    def test_role_and_email_cannot_be_set(self, make_user):
        person = make_user()
        person.patch("users/me", json={"role": "admin", "email": "x@example.com"})
        with get_engine().connect() as connection:
            assert connection.execute(text("SELECT role, email FROM users")).one() == (
                "member",
                "asha@example.com",
            )


class TestAddresses:
    def test_round_trip_is_normalised(self, make_user):
        person = make_user()
        body = person.post("users/me/addresses", json=ADDRESS).json()
        assert (body["phone"], body["pin_code"], body["is_default"]) == ("9876543210", "560001", True)
        assert person.get("users/me/addresses").json() == [body]

    def test_stored_encrypted(self, make_user):
        make_user().post("users/me/addresses", json=ADDRESS)
        with get_engine().connect() as connection:
            stored = connection.scalar(text("SELECT string_agg(a::text, '') FROM addresses a"))
            raw = connection.scalar(text("SELECT ciphertext FROM addresses"))
        for private in ("Asha", "9876543210", "MG Road"):
            assert private not in stored and private.encode() not in raw

    def test_other_people_cannot_reach_it(self, client, make_user):
        owner, other = make_user(), make_user("ravi@example.com")
        url = f"users/me/addresses/{owner.post('users/me/addresses', json=ADDRESS).json()['id']}"
        assert other.get("users/me/addresses").json() == []
        assert other.put(url, json=ADDRESS).status_code == 404
        assert other.delete(url).status_code == 404
        assert client.get("users/me/addresses").status_code == 401
        assert len(owner.get("users/me/addresses").json()) == 1

    def test_exactly_one_default(self, make_user):
        person = make_user()
        first = person.post("users/me/addresses", json=ADDRESS).json()
        second = person.post("users/me/addresses", json={**ADDRESS, "is_default": True}).json()
        assert [a["is_default"] for a in person.get("users/me/addresses").json()] == [True, False]
        person.put(f"users/me/addresses/{first['id']}", json={**ADDRESS, "is_default": True})
        assert person.get("users/me/addresses").json()[0]["id"] == first["id"]
        person.delete(f"users/me/addresses/{first['id']}")
        left = person.get("users/me/addresses").json()
        assert [(a["id"], a["is_default"]) for a in left] == [(second["id"], True)]

    def test_limit_holds_under_concurrency(self, make_user):
        person = make_user()
        with ThreadPoolExecutor(8) as pool:
            codes = list(
                pool.map(
                    lambda _: (
                        person.post("users/me/addresses", json={**ADDRESS, "is_default": True}).status_code
                    ),
                    range(8),
                )
            )
        assert sorted(codes) == [201] * 5 + [409] * 3


class TestDeletion:
    def test_erases_and_frees_the_email(self, client, make_user):
        person = make_user()
        name = username(person)
        person.post("users/me/addresses", json=ADDRESS)
        assert person.post("users/me/delete", json={"password": "wrong"}).status_code == 403
        assert person.post("users/me/delete", json={"password": PASSWORD}).status_code == 204

        assert person.get("users/me").status_code == 401
        assert client.get(f"users/{name}").status_code == 404
        with get_engine().connect() as connection:
            assert connection.scalar(text("SELECT count(*) FROM addresses")) == 0
            assert connection.scalar(text("SELECT count(*) FROM user_profiles")) == 0
            assert "asha" not in connection.scalar(text("SELECT string_agg(u::text, '') FROM users u"))
        make_user()  # the same email can sign up again
