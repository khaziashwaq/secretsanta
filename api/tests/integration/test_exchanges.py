from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from sqlalchemy import text

from app.core.config import DEV_TICK_SECRET
from app.core.db import get_engine
from tests.conftest import PASSWORD

DATES = ("join_deadline", "voting_deadline", "matching_at", "dispatch_deadline", "delivery_deadline")
DAYS = dict(zip(DATES, (10, 12, 15, 24, 33), strict=True))


def body(**changes):
    now = datetime.now(UTC)
    return {
        "name": "Childhood in a Box",
        "description": "One book you'd press into anyone's hands.",
        "theme": "childhood",
        "cover_key": "books",
        "visibility": "public",
        "min_participants": 3,
        "max_participants": 50,
        "budgets_paise": [50000, 30000, 75000],
        "dates": {name: (now + timedelta(days=days)).isoformat() for name, days in DAYS.items()},
        **changes,
    }


def create(person, **changes):
    response = person.post("exchanges", json=body(**changes), headers={"Idempotency-Key": str(uuid4())})
    assert response.status_code == 201, response.text
    return response.json()


def join(person, exchange, invite=None, **data):
    headers = {"X-Invite": invite} if invite else {}
    return person.post(f"exchanges/{exchange['slug']}/join", json=data, headers=headers)


def option(exchange, rupees):
    return next(o["id"] for o in exchange["budgeting"]["options"] if o["amount_paise"] == rupees * 100)


def vote(person, exchange, rupees):
    return person.post(f"exchanges/{exchange['slug']}/votes", json={"option_id": option(exchange, rupees)})


def pass_time(exchange, deadline, extra="1 second"):
    """Move the whole exchange into the past, so that `deadline` was `extra` ago."""
    moved = ", ".join(f"{d} = {d} - shift.by" for d in DATES)
    with get_engine().begin() as connection:
        shift = f"(SELECT {deadline} - now() + interval '{extra}' AS by FROM exchanges WHERE slug = :slug)"
        by = connection.execute(text(f"SELECT by FROM {shift} s"), {"slug": exchange["slug"]}).scalar_one()
        connection.execute(
            text(f"UPDATE exchanges SET {moved.replace('shift.by', ':by')} WHERE slug = :slug"),
            {"slug": exchange["slug"], "by": by},
        )
        connection.execute(
            text(
                "UPDATE exchange_members SET joined_at = joined_at - :by, ended_at = ended_at - :by"
                " WHERE exchange_id = (SELECT id FROM exchanges WHERE slug = :slug)"
            ),
            {"slug": exchange["slug"], "by": by},
        )


def stored(exchange, column="status"):
    with get_engine().connect() as connection:
        query = text(f"SELECT {column} FROM exchanges WHERE slug = :slug")
        return connection.execute(query, {"slug": exchange["slug"]}).scalar_one()


def tick(client, secret=DEV_TICK_SECRET):
    return client.post("internal/tick", headers={"X-Tick-Secret": secret})


def error(response):
    return response.status_code, response.json()["error"]["code"]


class TestCreating:
    def test_creator_joins_and_sees_costs(self, people):
        made = create(people(1)[0])
        assert made["status"] == "open"
        assert made["member_count"] == 1
        assert made["budgets_paise"] == [30000, 50000, 75000]
        assert made["viewer"] == {
            "is_member": True, "is_creator": True, "max_total_paise": None, "join_block": None,
            "box": None, "needs": ["box", "address"], "destination": None, "parcel": "none",
            "backup_parcel": "none", "backup_volunteer": False, "incoming": None,
        }  # fmt: skip
        assert made["postage"]["price_kind"] == "published_tariff"
        assert made["postage"]["tax_paise"] is None

    def test_a_retry_returns_the_same_exchange(self, people):
        [person] = people(1)
        key = {"Idempotency-Key": str(uuid4())}
        data = body()
        with ThreadPoolExecutor(5) as pool:
            made = list(pool.map(lambda _: person.post("exchanges", json=data, headers=key), range(5)))
        assert {r.status_code for r in made} == {201}
        assert len({r.json()["slug"] for r in made}) == 1

    def test_needs_a_confirmed_email(self, make_user):
        response = make_user(verified=False).post(
            "exchanges", json=body(), headers={"Idempotency-Key": str(uuid4())}
        )
        assert error(response) == (403, "email_not_verified")

    @pytest.mark.parametrize(
        "bad",
        [
            {"budgets_paise": [30000]},
            {"budgets_paise": [30000, 30000]},
            {"budgets_paise": [30000, 30050]},
            {"budgets_paise": [30000, 9900]},
            {"budgets_paise": [i * 10000 for i in range(1, 7)]},
            {"min_participants": 2},
            {"min_participants": 20, "max_participants": 10},
            {"max_participants": 501},
            {"allowed_states": []},
            {"name": "\u200b\u200b\u200b"},
            {"theme": "mischief"},
        ],
    )
    def test_refuses(self, people, bad):
        response = people(1)[0].post("exchanges", json=body(**bad), headers={"Idempotency-Key": str(uuid4())})
        assert response.status_code == 422

    @pytest.mark.parametrize(
        "days",
        [
            {"join_deadline": 0},
            {"voting_deadline": 9},
            {"matching_at": 12.5},
            {"dispatch_deadline": 16},
            {"delivery_deadline": 26},
            {"join_deadline": 100, "voting_deadline": 101, "matching_at": 103, "dispatch_deadline": 110,
             "delivery_deadline": 120},
        ],
    )  # fmt: skip
    def test_refuses_impossible_dates(self, people, days):
        now = datetime.now(UTC)
        dates = {k: (now + timedelta(days=d)).isoformat() for k, d in (DAYS | days).items()}
        response = people(1)[0].post(
            "exchanges", json=body(dates=dates), headers={"Idempotency-Key": str(uuid4())}
        )
        assert response.status_code == 422
        assert any(field.startswith("dates") for field in response.json()["error"]["fields"])

    def test_creator_must_be_inside_their_own_region(self, people):
        [person] = people(1)
        data = body(allowed_states=["KL"])
        send = lambda: person.post("exchanges", json=data, headers={"Idempotency-Key": str(uuid4())})  # noqa: E731
        assert "allowed_states" in send().json()["error"]["fields"]
        person.patch("users/me", json={"state_code": "KL"})
        assert send().status_code == 201


class TestManaging:
    def test_terms_lock_as_people_rely_on_them(self, people):
        creator, friend = people(2)
        made = create(creator)
        url = f"exchanges/{made['slug']}"
        later = {
            k: (datetime.fromisoformat(v) + timedelta(days=1)).isoformat() for k, v in made["dates"].items()
        }

        assert creator.patch(url, json={"dates": later}).status_code == 200
        assert creator.patch(url, json={"budgets_paise": [40000, 60000]}).json()["budgets_paise"] == [
            40000,
            60000,
        ]
        assert join(friend, made).status_code == 200
        assert error(creator.patch(url, json={"dates": made["dates"]})) == (409, "too_late")
        assert creator.patch(url, json={"dates": later, "name": "Renamed"}).json()["name"] == "Renamed"

        now = creator.get(url).json()
        assert vote(friend, now, 400).status_code == 200
        assert error(creator.patch(url, json={"budgets_paise": [30000, 50000]})) == (409, "too_late")
        assert creator.patch(url, json={"max_participants": 2}).status_code == 422
        assert error(friend.patch(url, json={"name": "Mine now"})) == (403, "not_the_creator")

    def test_cancelling(self, people):
        creator, friend = people(2)
        made = create(creator)
        assert error(friend.post(f"exchanges/{made['slug']}/cancel")) == (403, "not_the_creator")
        for _ in range(2):
            done = creator.post(f"exchanges/{made['slug']}/cancel").json()
            assert (done["status"], done["cancel_reason"]) == ("cancelled", "creator")
        assert error(join(friend, made)) == (409, "joining_closed")


class TestPrivacy:
    def test_private_looks_like_missing(self, client, people):
        creator, stranger = people(2)
        made = create(creator, visibility="private")
        slug, option_id = made["slug"], option(made, 300)
        for who in (client, stranger):
            for wrong in ({}, {"X-Invite": "guess"}):
                for path in ("", "/budgets", "/results"):
                    hidden = who.get(f"exchanges/{slug}{path}", headers=wrong)
                    missing = who.get(f"exchanges/nothing-abc234{path}", headers=wrong)
                    assert hidden.status_code == missing.status_code == 404
                    assert hidden.json()["error"]["message"] == missing.json()["error"]["message"]
        for send in (
            lambda: stranger.post(f"exchanges/{slug}/join", json={}),
            lambda: stranger.post(f"exchanges/{slug}/leave"),
            lambda: stranger.post(f"exchanges/{slug}/votes", json={"option_id": option_id}),
            lambda: stranger.post(f"exchanges/{slug}/cancel"),
            lambda: stranger.post(f"exchanges/{slug}/invite"),
            lambda: stranger.patch(f"exchanges/{slug}", json={"name": "Hello"}),
            lambda: stranger.get(f"exchanges/{slug}/members"),
        ):
            assert send().status_code == 404
        assert slug not in client.get("exchanges").text

    def test_invitation(self, client, people):
        creator, guest, late = people(3)
        made = create(creator, visibility="private")
        invite = made["invite_token"]
        seen = client.get(f"exchanges/{made['slug']}", headers={"X-Invite": invite})
        assert seen.status_code == 200
        assert seen.json()["invite_token"] is None
        assert join(guest, made, invite).json()["invite_token"] is None

        fresh = creator.post(f"exchanges/{made['slug']}/invite").json()["invite_token"]
        assert fresh != invite
        assert join(late, made, invite).status_code == 404
        assert join(late, made, fresh).status_code == 200
        assert guest.get(f"exchanges/{made['slug']}").status_code == 200  # already in, no link needed

    def test_nobody_sees_votes_limits_or_emails_of_others(self, client, people):
        creator, friend, stranger = people(3)
        made = create(creator)
        join(friend, made, max_total_paise=61700)
        vote(friend, made, 500)
        views = [c.get(f"exchanges/{made['slug']}") for c in (creator, stranger, client)]
        views += [creator.get(f"exchanges/{made['slug']}/members")]
        for view in views:
            assert view.status_code == 200
            assert "61700" not in view.text
            assert "@" not in view.text
        assert views[0].json()["budgeting"]["my_option_id"] is None
        assert set(views[-1].json()[0]) == {
            "username", "display_name", "avatar_key", "city", "state_code",
        }  # fmt: skip
        assert error(stranger.get(f"exchanges/{made['slug']}/members")) == (403, "not_a_member")
        assert friend.get(f"exchanges/{made['slug']}").json()["viewer"]["max_total_paise"] == 61700


class TestDiscovery:
    def names(self, client, **params):
        return [e["name"] for e in client.get("exchanges", params=params).json()["items"]]

    def test_filters(self, client, people):
        [person] = people(1)
        person.patch("users/me", json={"state_code": "KA"})
        create(person, name="Books 100% fun")
        create(person, name="Coffee club", theme="smells_good", description="", budgets_paise=[80000, 90000])
        create(person, name="Bengaluru only", theme="one_street", description="", allowed_states=["KA"])
        assert len(self.names(client)) == 3
        assert self.names(client, q="FUN books") == ["Books 100% fun"]
        assert self.names(client, q="100%") == ["Books 100% fun"]
        assert self.names(client, q="_") == []
        assert self.names(client, theme="smells_good") == ["Coffee club"]
        assert "Bengaluru only" not in self.names(client, state="KL")
        assert "Bengaluru only" in self.names(client, state="KA")
        assert "Coffee club" not in self.names(client, budget_max_paise=50000)

    @pytest.mark.parametrize("sort", ["closing", "newest"])
    def test_pages_cover_everything_once(self, client, people, sort):
        [person] = people(1)
        same_dates = body()["dates"]
        made = {create(person, dates=same_dates)["slug"] for _ in range(7)}
        seen, cursor = [], None
        while True:
            params = {"limit": 3, "sort": sort} | ({"cursor": cursor} if cursor else {})
            page = client.get("exchanges", params=params).json()
            seen += [e["slug"] for e in page["items"]]
            cursor = page["next_cursor"]
            if cursor is None:
                break
        assert len(seen) == 7
        assert set(seen) == made
        assert client.get("exchanges", params={"cursor": "nonsense"}).status_code == 422

    def test_closed_ones_disappear_before_the_scheduler_runs(self, client, people):
        made = create(people(1)[0])
        pass_time(made, "join_deadline")
        assert self.names(client) == []


class TestJoining:
    def test_joining_twice_is_harmless_and_leaving_frees_the_place(self, people):
        creator, a, b, c = people(4)
        made = create(creator, max_participants=3)
        assert join(a, made).json()["member_count"] == 2
        assert join(a, made).json()["member_count"] == 2
        assert join(b, made).status_code == 200
        assert error(join(c, made)) == (409, "exchange_full")
        assert c.get(f"exchanges/{made['slug']}").json()["viewer"]["join_block"] == "full"
        assert a.post(f"exchanges/{made['slug']}/leave").status_code == 204
        assert error(a.post(f"exchanges/{made['slug']}/leave")) == (403, "not_a_member")
        assert join(c, made).status_code == 200

    def test_fifty_at_once_never_exceed_the_limit(self, people):
        creator, *crowd = people(51)
        made = create(creator, max_participants=10)
        with ThreadPoolExecutor(50) as pool:
            codes = list(pool.map(lambda p: join(p, made).status_code, crowd))
        assert codes.count(200) == 9
        assert codes.count(409) == 41
        assert creator.get(f"exchanges/{made['slug']}").json()["member_count"] == 10

    def test_region(self, people):
        creator, local, outsider, unknown = people(4)
        creator.patch("users/me", json={"state_code": "KL"})
        local.patch("users/me", json={"state_code": "KL"})
        outsider.patch("users/me", json={"state_code": "KA"})
        made = create(creator, allowed_states=["KL"])
        assert join(local, made).status_code == 200
        assert error(join(outsider, made)) == (422, "outside_region")
        assert error(join(unknown, made)) == (422, "state_needed")

    def test_needs_a_confirmed_email(self, people, make_user):
        made = create(people(1)[0])
        assert error(join(make_user(verified=False), made)) == (403, "email_not_verified")

    def test_too_late(self, people):
        creator, *friends, late = people(4)
        made = create(creator)
        for friend in friends:
            join(friend, made)
        pass_time(made, "join_deadline")
        assert error(join(late, made)) == (409, "joining_closed")


class TestVoting:
    def test_one_vote_each_and_it_can_change(self, people):
        creator, friend, stranger = people(3)
        made = create(creator)
        join(friend, made)
        vote(friend, made, 300)
        after = vote(friend, made, 750).json()
        assert [o["votes"] for o in after["options"]] == [0, 0, 1]
        assert after["my_option_id"] == option(made, 750)
        assert error(vote(stranger, made, 300)) == (403, "not_a_member")

    def test_options_from_another_exchange_are_refused(self, people):
        [person] = people(1)
        made, other = create(person), create(person)
        response = person.post(f"exchanges/{made['slug']}/votes", json={"option_id": option(other, 300)})
        assert error(response) == (422, "unknown_option")

    def test_fifty_people_voting_repeatedly_at_once(self, people):
        creator, *crowd = people(50)
        made = create(creator)
        voters = [creator, *crowd]
        with ThreadPoolExecutor(50) as pool:
            assert set(pool.map(lambda p: join(p, made).status_code, crowd)) == {200}
            ballots = [(p, r) for p in voters for r in (300, 750, 500)]
            assert set(pool.map(lambda b: vote(b[0], made, b[1]).status_code, ballots)) == {200}
        options = creator.get(f"exchanges/{made['slug']}/budgets").json()["options"]
        assert sum(o["votes"] for o in options) == 50

    def test_deadline_result_and_tie(self, client, people):
        creator, a, b, c = members = people(4)
        made = create(creator)
        for person in (a, b, c):
            join(person, made)
        for person, rupees in zip(members, (750, 750, 500, 500), strict=True):
            vote(person, made, rupees)
        url = f"exchanges/{made['slug']}"
        assert error(client.get(f"{url}/results")) == (409, "no_result")
        pass_time(made, "voting_deadline")
        assert error(vote(a, made, 300)) == (409, "voting_closed")
        result = client.get(f"{url}/results").json()
        assert (result["winning_amount_paise"], result["tied"]) == (50000, True)
        assert client.get(url).json()["status"] == "review"

    def test_a_vote_that_waits_past_the_deadline_is_late(self, people):
        """It arrives in time but gets its turn too late, because something else holds the exchange."""
        creator, a, b = people(3)
        made = create(creator)
        join(a, made)
        join(b, made)
        pass_time(made, "voting_deadline", extra="-700 milliseconds")
        with ThreadPoolExecutor(1) as pool, get_engine().connect() as holder:
            holder.execute(
                text("SELECT 1 FROM exchanges WHERE slug = :slug FOR UPDATE"), {"slug": made["slug"]}
            )
            waiting = pool.submit(vote, a, made, 750)
            holder.execute(text("SELECT pg_sleep(1)"))
            holder.rollback()
            assert error(waiting.result()) == (409, "voting_closed")

    def test_leaving_takes_the_vote_only_while_voting_is_open(self, people):
        creator, a, b, c = people(4)
        made = create(creator)
        for person in (a, b, c):
            join(person, made)
            vote(person, made, 750)
        url = f"exchanges/{made['slug']}"
        c.post(f"{url}/leave")
        assert creator.get(url).json()["budgeting"]["options"][2]["votes"] == 2
        pass_time(made, "voting_deadline")
        assert a.post(f"{url}/leave").status_code == 204
        after = creator.get(url).json()
        assert after["budgeting"]["options"][2]["votes"] == 2
        assert (after["winning_amount_paise"], after["member_count"]) == (75000, 2)


class TestScheduler:
    def test_needs_its_secret(self, client):
        assert tick(client, "guess").status_code == 404
        assert tick(client, "").status_code == 404

    def test_too_few_people_cancels(self, client, people):
        creator, friend = people(2)
        made = create(creator)
        join(friend, made)
        pass_time(made, "join_deadline")
        assert tick(client).json() == {"exchanges_advanced": 1, "emails_sent": 2}
        assert (stored(made), stored(made, "cancel_reason")) == ("cancelled", "too_few_people")
        assert tick(client).json() == {"exchanges_advanced": 0, "emails_sent": 0}

    def test_running_late_gives_the_punctual_answer(self, client, people):
        """Three people were in at the deadline. One left afterwards, before the scheduler woke up."""
        creator, a, b = people(3)
        made = create(creator)
        join(a, made)
        join(b, made)
        vote(b, made, 750)
        pass_time(made, "voting_deadline", extra="3 hours")
        with get_engine().begin() as connection:  # left between the joining deadline and now
            connection.execute(
                text(
                    "UPDATE exchange_members SET status = 'left', ended_at = now() - interval '1 hour'"
                    " WHERE id = (SELECT member_id FROM budget_votes)"
                )
            )
        tick(client)
        assert (stored(made), stored(made, "winning_amount_paise")) == ("review", 75000)

    def test_too_few_left_by_matching_time_cancels(self, client, people):
        creator, a, b = people(3)
        made = create(creator)
        join(a, made)
        join(b, made)
        pass_time(made, "voting_deadline")
        tick(client)
        b.post(f"exchanges/{made['slug']}/leave")
        assert stored(made) == "review"
        pass_time(made, "matching_at")
        tick(client)
        assert stored(made) == "cancelled"

    def test_simultaneous_runs_are_safe(self, client, people):
        [person] = people(1)
        made = [create(person) for _ in range(4)]
        for exchange in made:
            pass_time(exchange, "join_deadline")
        with ThreadPoolExecutor(4) as pool:
            ran = list(pool.map(lambda _: tick(client).json()["exchanges_advanced"], range(4)))
        tick(client)
        assert sum(ran) <= 4
        assert {stored(e) for e in made} == {"cancelled"}


class TestOwnList:
    def test_shows_joined_and_created_with_current_status(self, people):
        creator, friend = people(2)
        made = create(creator)
        create(creator, name="Not joined")
        join(friend, made)
        assert [e["slug"] for e in friend.get("exchanges/mine").json()] == [made["slug"]]
        pass_time(made, "join_deadline")
        assert friend.get("exchanges/mine").json()[0]["status"] == "cancelled"
        assert len(creator.get("exchanges/mine").json()) == 2

    def test_deleting_an_account_leaves_everything(self, client, people, make_user):
        [creator] = people(1)
        person = make_user()
        made, own = create(creator), create(person)
        join(person, made)
        vote(person, made, 750)
        assert person.post("users/me/delete", json={"password": PASSWORD}).status_code == 204
        seen = client.get(f"exchanges/{made['slug']}").json()
        assert seen["member_count"] == 1
        assert sum(o["votes"] for o in seen["budgeting"]["options"]) == 0
        orphan = client.get(f"exchanges/{own['slug']}").json()
        assert (orphan["creator"], orphan["member_count"]) == (None, 0)
