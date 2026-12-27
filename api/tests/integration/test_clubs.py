"""Mail clubs: the public page, joining, a member's private page, posting day and the content kit."""

import re
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient

from app.admin import main as admin_command
from app.core.config import Settings, get_settings
from app.core.db import get_session_factory
from app.main import app
from app.modules.clubs import service
from app.modules.clubs.service import INDIA
from tests.conftest import PASSWORD
from tests.helpers import ADDRESS, picture, rows
from tests.integration.test_exchanges import error, tick

CLUB = {
    "slug": "enchanted-post",
    "name": "Enchanted Post",
    "tagline": "Mail from places that don't exist",
    "price_paise": 49900,
    "price_note": "postage included",
    "payment_url": "https://rzp.io/rzp/enchanted",
    "instagram": "@enchanted_post",
    "wait_days": 14,
}


def day(offset=0):
    return (datetime.now(INDIA).date() + timedelta(days=offset)).isoformat()


def add_box(owner, title="Isle of Everblue", closes=10, posts=13, **changes):
    body = {"title": title, "closes_on": day(closes), "posts_on": day(posts), "items": ["Map", "Stamp"]}
    response = owner.post("my-club/boxes", json={**body, **changes})
    assert response.status_code == 201, response.text
    return response.json()


def close(box, days_ago=1):
    """Move a box into the past."""
    rows(
        "UPDATE club_boxes SET closes_on = :closes, posts_on = :posts WHERE id = :id",
        closes=day(-days_ago), posts=day(1 - days_ago), id=box["id"],
    )  # fmt: skip


def join(client, email="riya@example.com", **changes):
    return client.post("clubs/enchanted-post/join", json={**ADDRESS, "email": email, **changes})


def key_from(outbox, to="riya@example.com"):
    mail = next(m for m in reversed(outbox.messages) if m["to"] == to and "#token=" in m["text"])
    return {"X-Member-Key": re.search(r"#token=(\S+)", mail["text"])[1]}


@pytest.fixture
def owner(people):
    owner = people(1)[0]
    assert owner.post("my-club", json=CLUB).status_code == 201
    return owner


def posting(owner, box):
    return owner.get(f"my-club/boxes/{box['id']}/posting").json()["rows"]


def mark(owner, box, action, *ids):
    ids = ids or [row["member_id"] for row in posting(owner, box)]
    return owner.put(f"my-club/boxes/{box['id']}/parcels", json={"member_ids": ids, "action": action})


class TestClub:
    def test_needs_a_confirmed_account(self, client, make_user):
        assert error(client.get("my-club")) == (401, "not_signed_in")
        assert error(make_user(verified=False).post("my-club", json=CLUB)) == (403, "email_not_verified")

    def test_create_change_and_one_each(self, client, owner, people):
        assert owner.get("my-club").json()["instagram"] == "enchanted_post"
        assert error(owner.post("my-club", json={**CLUB, "slug": "second"})) == (409, "already_exists")
        other = people(1)[0]
        assert other.get("my-club").json() is None
        assert other.post("my-club", json=CLUB).json()["error"]["fields"].keys() == {"slug"}
        assert owner.put("my-club", json={**CLUB, "slug": "everblue"}).status_code == 200
        assert client.get("clubs/Everblue").json()["name"] == "Enchanted Post"
        assert owner.put("my-club", json=CLUB).status_code == 200
        join(client)
        assert owner.put("my-club", json={**CLUB, "slug": "moved"}).json()["error"]["fields"].keys() == {
            "slug"
        }

    @pytest.mark.parametrize(
        "url",
        [
            "http://rzp.io/rzp/x", "https://evil.example/rzp.io", "https://rzp.io.evil.example/x",
            "https://rzp.io@evil.example/x", "https://notrazorpay.com/x", "javascript:alert(1)", "https://rzp.io/",
            "https://evil.example\\@rzp.io/x", "https://rzp.io:99999/x", "https://rzp.io:444/x",
        ],
    )  # fmt: skip
    def test_payment_link_must_be_razorpay(self, owner, url):
        assert (
            "payment_url" in owner.put("my-club", json={**CLUB, "payment_url": url}).json()["error"]["fields"]
        )

    def test_admin_and_deletion_take_it_down(self, client, make_user):
        owner = make_user()
        owner.post("my-club", json=CLUB)
        join(client)
        admin_command(["hide-club", "enchanted-post"])
        assert client.get("clubs/enchanted-post").status_code == 404
        assert owner.get("my-club").json()["is_hidden"] is True
        admin_command(["show-club", "enchanted-post"])
        assert client.get("clubs/enchanted-post").status_code == 200
        done = owner.post("users/me/delete", json={"password": PASSWORD})
        assert done.status_code == 204, done.text
        assert client.get("clubs/enchanted-post").status_code == 404
        assert rows("SELECT count(*) FROM club_members") == [(0,)]


class TestBoxes:
    def test_page_moves_on_by_itself(self, client, owner):
        assert client.get("clubs/enchanted-post").json()["current"] is None
        first = add_box(owner, "First", closes=0, posts=2)  # still open on its last day
        second = add_box(owner, "Second", closes=30, posts=33)
        page = client.get("clubs/enchanted-post")
        assert page.json()["current"]["title"] == "First" and "Second" not in page.text
        assert [b["state"] for b in owner.get("my-club/boxes").json()] == ["upcoming", "current"]
        close(first)
        page = client.get("clubs/enchanted-post").json()
        assert page["current"]["title"] == "Second" and [b["title"] for b in page["past"]] == ["First"]
        close(second)
        page = client.get("clubs/enchanted-post").json()
        assert page["current"] is None and len(page["past"]) == 2

    def test_dates(self, owner):
        body = {"title": "Box", "closes_on": day(-1), "posts_on": day(3)}
        assert "closes_on" in owner.post("my-club/boxes", json=body).json()["error"]["fields"]
        same = {**body, "closes_on": day(3)}
        assert error(owner.post("my-club/boxes", json=same)) == (422, "invalid_input")
        box = add_box(owner)
        close(box)
        unchanged = {"title": "New name", "closes_on": day(-1), "posts_on": day(0)}
        assert owner.put(f"my-club/boxes/{box['id']}", json=unchanged).json()["title"] == "New name"

    def test_photos_are_private_until_the_box_shows(self, client, owner, people):
        add_box(owner, "First", closes=5, posts=8)
        hidden = add_box(owner, "Second", closes=30, posts=33)
        made = owner.post(f"my-club/boxes/{hidden['id']}/photos", json={"photo": picture(), "caption": "Map"})
        photo = made.json()["photos"][0]["id"]
        assert client.get(f"clubs/enchanted-post/photos/{photo}").status_code == 404
        assert owner.get(f"my-club/photos/{photo}").headers["content-type"] == "image/jpeg"
        stranger = people(1)[0]
        assert stranger.get(f"my-club/photos/{photo}").status_code == 404
        assert stranger.delete(f"my-club/photos/{photo}").status_code == 404
        close({"id": hidden["id"]})
        assert client.get(f"clubs/enchanted-post/photos/{photo}").status_code == 200
        for _ in range(5):
            owner.post(f"my-club/boxes/{hidden['id']}/photos", json={"photo": picture()})
        full = owner.post(f"my-club/boxes/{hidden['id']}/photos", json={"photo": picture()})
        assert error(full) == (409, "too_many")
        assert owner.delete(f"my-club/photos/{photo}").status_code == 204

    def test_owners_cannot_touch_each_other(self, client, owner, people):
        box = add_box(owner)
        join(client)
        member = posting(owner, box)[0]["member_id"]
        other = people(1)[0]
        other.post("my-club", json={**CLUB, "slug": "other"})
        theirs = other.post(
            "my-club/boxes", json={"title": "Theirs", "closes_on": day(3), "posts_on": day(5)}
        ).json()
        for method, path in [
            ("GET", ""), ("DELETE", ""), ("GET", "/posting"), ("GET", "/content"),
        ]:  # fmt: skip
            assert other.request(method, f"my-club/boxes/{box['id']}{path}").status_code == 404
        assert mark(other, theirs, "paid", member).json()["rows"] == []
        assert mark(other, box, "paid", member).status_code == 404
        other.delete(f"my-club/members/{member}")
        assert len(owner.get("my-club/members").json()) == 1


class TestJoining:
    def test_joining_is_private_and_encrypted(self, client, owner, outbox):
        add_box(owner)
        done = join(client)
        assert (done.status_code, done.json()) == (201, {"payment_url": CLUB["payment_url"]})
        page = client.get("clubs/enchanted-post").text
        assert not any(secret in page for secret in ("riya@", "Secret Name", "Hidden Lane", "owner"))
        [(sealed,)] = rows("SELECT ciphertext FROM club_members")
        assert b"Hidden" not in bytes(sealed)
        own = client.get("clubs/enchanted-post/member", headers=key_from(outbox))
        assert own.json()["going_to"] == "Shillong 793001"
        assert not any(secret in own.text for secret in ("riya@", "Secret Name", "Hidden Lane", "9876543210"))

    def test_second_join_changes_nothing_and_looks_the_same(self, client, owner, outbox):
        first = join(client)
        again = join(client, "RIYA@example.com", line1="Attacker House", city="Pune")
        assert (again.status_code, again.json()) == (first.status_code, first.json())
        assert outbox.messages[-1]["subject"] == "Your link for Enchanted Post"
        member = client.get("clubs/enchanted-post/member", headers=key_from(outbox)).json()
        assert member["going_to"] == "Shillong 793001"
        known = client.post("clubs/enchanted-post/link", json={"email": "riya@example.com"})
        sent = len(outbox.messages)
        unknown = client.post("clubs/enchanted-post/link", json={"email": "nobody@example.com"})
        assert (known.status_code, known.text) == (unknown.status_code, unknown.text)
        assert len(outbox.messages) == sent

    def test_double_click_is_one_membership(self, client, owner):
        with ThreadPoolExecutor(4) as pool:
            assert {r.status_code for r in pool.map(lambda _: join(client), range(4))} == {201}
        assert rows("SELECT count(*) FROM club_members") == [(1,)]

    def test_closed_club(self, client, owner):
        owner.put("my-club", json={**CLUB, "accepting": False})
        assert error(join(client)) == (409, "not_accepting")

    def test_bad_keys(self, client, owner, outbox, people):
        join(client)
        good = key_from(outbox)["X-Member-Key"]
        for bad in ("", "x", good[:-1] + ("0" if good[-1] != "0" else "1"), good.split(".")[0], "é.é"):
            response = client.get("clubs/enchanted-post/member", headers={"X-Member-Key": bad.encode()})
            assert response.status_code == 404
        people(1)[0].post("my-club", json={**CLUB, "slug": "other"})
        assert client.get("clubs/other/member", headers={"X-Member-Key": good}).status_code == 404

    def test_pause_cancel_and_come_back(self, client, owner, outbox):
        box = add_box(owner)
        join(client)
        key = key_from(outbox)

        def status(value):
            return client.put("clubs/enchanted-post/member/status", headers=key, json={"status": value})

        assert status("paused").json()["status"] == "paused"
        assert "Razorpay" in outbox.messages[-1]["text"] and "has paused" in outbox.messages[-1]["subject"]
        assert posting(owner, box) == []
        assert status("cancelled").status_code == 200
        rows("UPDATE club_members SET cancelled_at = now() - interval '61 days'")
        tick(client)
        assert rows("SELECT ciphertext, nonce FROM club_members") == [(None, None)]
        assert owner.get("my-club/members").json()[0]["name"] == "Address erased"
        assert error(status("active")) == (409, "address_needed")
        moved = client.put(
            "clubs/enchanted-post/member/address", headers=key, json={**ADDRESS, "city": "Pune"}
        )
        assert moved.json()["going_to"] == "Pune 793001"
        assert status("active").status_code == 200
        assert len(posting(owner, box)) == 1


class TestPostingDay:
    def test_paid_then_posted(self, client, owner, outbox):
        box = add_box(owner)
        join(client)
        join(client, "dev@example.com", recipient_name="Dev Rao")
        dev, riya = posting(owner, box)
        assert (dev["name"], dev["paid"], dev["address"]) == ("Dev Rao", False, None)
        mark(owner, box, "posted", riya["member_id"])
        assert not any(row["posted_at"] for row in posting(owner, box))  # nobody unpaid can be posted
        paid = mark(owner, box, "paid", riya["member_id"]).json()["rows"][1]
        assert paid["address"]["line1"] == "221 Hidden Lane"
        owner.put(
            f"my-club/boxes/{box['id']}/parcels/{riya['member_id']}/tracking", json={"tracking": "ed123in"}
        )
        before = len(outbox.messages)
        posted = mark(owner, box, "posted").json()
        assert (posted["box"]["paid"], posted["box"]["posted"]) == (1, 1)
        news = outbox.messages[before:]
        assert [m["to"] for m in news] == ["riya@example.com"] and "ED123IN" in news[0]["text"]
        assert error(mark(owner, box, "unpaid", riya["member_id"])) == (409, "already_posted")
        mark(owner, box, "unposted", riya["member_id"])
        mark(owner, box, "posted", riya["member_id"])
        assert len(outbox.messages) == before + 1  # the same news is never sent twice
        assert error(owner.delete(f"my-club/boxes/{box['id']}")) == (409, "has_parcels")

    def test_failed_email_is_retried_by_the_scheduler(self, client, owner, outbox):
        box = add_box(owner)
        join(client)
        mark(owner, box, "paid")
        works, outbox.send = outbox.send, None  # calling None fails
        mark(owner, box, "posted")
        assert rows("SELECT email_status, email_attempts FROM club_parcels") == [("pending", 1)]
        outbox.send = works
        tick(client)
        assert rows("SELECT email_status FROM club_parcels") == [("sent",)]

    def test_paid_member_who_cancels_stays_on_the_list(self, client, owner, outbox):
        box = add_box(owner)
        join(client)
        mark(owner, box, "paid")
        client.put(
            "clubs/enchanted-post/member/status", headers=key_from(outbox), json={"status": "cancelled"}
        )
        assert [(r["status"], r["paid"]) for r in posting(owner, box)] == [("cancelled", True)]

    def test_joining_after_closing_is_for_the_next_box(self, client, owner):
        old, new = add_box(owner, "Old"), add_box(owner, "New", closes=30, posts=33)
        close(old)
        join(client)
        assert (posting(owner, old), len(posting(owner, new))) == ([], 1)

    def test_lost_mail(self, client, owner, outbox):
        box = add_box(owner)
        join(client)
        key = key_from(outbox)

        def report():
            return client.post(
                f"clubs/enchanted-post/member/lost/{box['id']}", headers=key, json={"note": "Still nothing"}
            )

        assert report().status_code == 404
        mark(owner, box, "paid")
        mark(owner, box, "posted")
        assert error(report()) == (409, "too_early")
        rows("UPDATE club_parcels SET posted_at = now() - interval '14 days'")
        parcel = client.get("clubs/enchanted-post/member", headers=key).json()["parcels"][0]
        assert parcel["can_report"] is True
        before = len(outbox.messages)
        assert report().json()["parcels"][0]["lost_at"]
        report()
        assert len(outbox.messages) == before + 1 and "Still nothing" in outbox.messages[-1]["text"]
        assert owner.get("my-club/boxes").json()[0]["lost"] == 1
        assert error(mark(owner, box, "unposted")) == (409, "reported")
        assert mark(owner, box, "sorted").json()["box"]["lost"] == 0


class TestContentKit:
    def test_plan_and_one_reminder_a_day(self, client, owner, outbox):
        box = add_box(owner)
        for caption in ("", "Map", "Stamp"):
            owner.post(f"my-club/boxes/{box['id']}/photos", json={"photo": picture(), "caption": caption})
        kit = owner.get(f"my-club/boxes/{box['id']}/content").json()
        assert [p["kind"] for p in kit["posts"]] == [
            "reveal", "item", "item", "closing_soon", "last_day", "posting",
        ]  # fmt: skip
        days = [p["day"] for p in kit["posts"]]
        assert days == sorted(set(days)) and days[0] == day() and days[-2:] == [day(10), day(13)]
        assert "₹499 (postage included)" in kit["posts"][0]["caption"]

        def remind(offset, hour=10):
            at = datetime.now(INDIA).replace(hour=hour) + timedelta(days=offset)
            with get_session_factory()() as session:
                return service.remind_owners(session, outbox, at=at)

        assert [remind(0), remind(10, hour=8), remind(10), remind(10), remind(11)] == [0, 0, 1, 0, 0]
        assert outbox.messages[-1]["subject"] == "Today's post: Last day to order"
        owner.put("my-club", json={**CLUB, "reminders": False})
        assert remind(13) == 0


PLAN_LINK = "https://rzp.io/rzp/postday"


class TestPlan:
    """Ten active members are free. Bigger clubs are asked to pay, and nobody is ever locked out."""

    @pytest.fixture
    def on_sale(self, monkeypatch):
        monkeypatch.setattr(get_settings(), "plan_payment_url", PLAN_LINK)

    @staticmethod
    def fill(client, count, start=0):
        for i in range(start, start + count):
            assert join(client, f"member{i}@example.com").status_code == 201

    @staticmethod
    def asked(owner):
        club = owner.get("my-club").json()
        assert (club["plan_payment_url"] is not None) == club["needs_plan"]
        return club["needs_plan"]

    def test_eleventh_active_member_brings_the_button(self, client, owner, outbox, on_sale):
        self.fill(client, 10)
        assert not self.asked(owner)
        self.fill(client, 1, start=10)
        assert owner.get("my-club").json()["plan_payment_url"] == PLAN_LINK
        assert join(client, "later@example.com").status_code == 201  # joining still works
        for who in ("member0@example.com", "member1@example.com"):
            key = key_from(outbox, who)
            client.put("clubs/enchanted-post/member/status", json={"status": "paused"}, headers=key)
        assert not self.asked(owner)

    def test_nothing_is_asked_until_there_is_a_way_to_pay(self, client, owner):
        self.fill(client, 11)
        assert not self.asked(owner)

    def test_switched_by_hand(self, client, owner, on_sale):
        self.fill(client, 11)
        assert "paid" in admin_command(["set-plan", "enchanted-post", "paid"])
        assert not self.asked(owner)
        admin_command(["set-plan", "enchanted-post", "free"])
        assert self.asked(owner)
        admin_command(["set-plan", "enchanted-post", "founder"])
        assert not self.asked(owner)
        with pytest.raises(SystemExit):
            admin_command(["set-plan", "enchanted-post", "gold"])
        with pytest.raises(SystemExit):
            admin_command(["set-plan", "nobody", "paid"])

    def test_owner_cannot_choose_and_visitors_cannot_see(self, client, owner, on_sale):
        self.fill(client, 11)
        owner.put("my-club", json={**CLUB, "plan": "paid", "needs_plan": False})
        assert self.asked(owner)
        assert "plan" not in client.get("clubs/enchanted-post").text

    def test_only_a_razorpay_link_is_accepted(self):
        assert Settings(plan_payment_url="").plan_payment_url is None
        with pytest.raises(ValueError):
            Settings(plan_payment_url="https://rzp.io.evil.example/pay")


def test_clubs_from_before_the_plan_stay_free(owner):
    config = Config("alembic.ini")
    command.downgrade(config, "0006")
    command.upgrade(config, "head")
    assert rows("SELECT plan FROM clubs")[0][0] == "founder"
    rows("DELETE FROM clubs")
    assert owner.post("my-club", json=CLUB).status_code == 201
    assert rows("SELECT plan FROM clubs")[0][0] == "free"


def test_member_key_and_email_stay_out_of_logs(owner, outbox, capsys):
    visitor = TestClient(app, base_url="http://testserver/api/v1/")
    join(visitor)
    key = key_from(outbox)
    visitor.get("clubs/enchanted-post/member", headers=key)
    out = capsys.readouterr().out
    assert key["X-Member-Key"][:20] not in out and "riya@" not in out and "Hidden" not in out
