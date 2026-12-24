import json
import logging
import time
from concurrent.futures import ThreadPoolExecutor

import pytest

from app.core.crypto import Sealed, get_address_cipher
from app.main import app
from app.modules.matching import service as matching
from tests.conftest import PASSWORD
from tests.helpers import (
    ADDRESS,
    IDEAS,
    active_pairs,
    assignment,
    gathered,
    matched,
    me,
    prepare,
    rows,
)
from tests.integration.test_exchanges import create, error, join, pass_time, stored, tick, vote


def leave(person, made, reason="time"):
    return person.post(f"exchanges/{made['slug']}/leave", json={"reason": reason})


def names(members):
    return {me(p)["username"]: p for p in members}


def viewer(person, made):
    return person.get(f"exchanges/{made['slug']}").json()["viewer"]


def make_admin(person):
    rows("UPDATE users SET role = 'admin' WHERE id = (SELECT user_id FROM user_profiles WHERE username = :u)",
         u=me(person)["username"])  # fmt: skip
    return person


def assert_ring(pairs, members):
    everyone = set(names(members))
    assert set(pairs) == set(pairs.values()) == everyone
    assert all(a != b for a, b in pairs.items())


class TestMatching:
    @pytest.mark.parametrize("count", [3, 4, 9])
    def test_everyone_gives_and_receives_once(self, client, people, count):
        members = people(count)
        made = matched(client, members)
        assert stored(made) == "matched"
        pairs = active_pairs(made)
        assert_ring(pairs, members)
        for name, person in names(members).items():
            assert assignment(person, made).json()["recipient"]["username"] == pairs[name]

    def test_simultaneous_triggers_make_one_match(self, client, people):
        members = people(5)
        made = gathered(members)
        admin = make_admin(members[0])
        pass_time(made, "matching_at")
        url = f"exchanges/{made['slug']}"
        work = [lambda: tick(client), lambda: client.get(url), lambda: admin.post(f"{url}/match")] * 4
        with ThreadPoolExecutor(12) as pool:
            answers = [f.result() for f in [pool.submit(job) for job in work]]
        assert {a.status_code for a in answers} == {200}
        assert rows("SELECT kind, status FROM match_runs") == [("initial", "succeeded")]
        assert rows("SELECT count(*) FROM assignments") == [(5,)]
        assert_ring(active_pairs(made), members)

    def test_never_early_even_for_an_admin(self, client, people):
        members = people(3)
        made = gathered(members)
        answer = make_admin(members[0]).post(f"exchanges/{made['slug']}/match")
        assert answer.json() == {"status": "open", "participant_count": 3}
        assert rows("SELECT * FROM match_runs") == []

    def test_a_crash_halfway_changes_nothing_and_others_still_match(self, client, people, monkeypatch):
        first, second = people(3), people(3)
        broken, fine = gathered(first), gathered(second)
        real = matching._assign

        def crash(session, run, pairs):
            real(session, run, pairs)
            if run.exchange_id == broken_id:
                raise RuntimeError("the database went away")

        [(broken_id,)] = rows("SELECT id FROM exchanges WHERE slug = :s", s=broken["slug"])
        monkeypatch.setattr(matching, "_assign", crash)
        pass_time(broken, "matching_at")
        pass_time(fine, "matching_at")
        assert tick(client).json()["exchanges_advanced"] == 1
        assert (stored(broken), stored(fine)) == ("open", "matched")
        assert active_pairs(broken) == {}
        kinds = rows("SELECT count(*) FROM notifications WHERE exchange_id = :e", e=broken_id)
        assert kinds == [(0,)]
        monkeypatch.undo()
        tick(client)
        assert_ring(active_pairs(broken), first)

    def test_people_who_are_not_ready_are_taken_out_and_told(self, client, people, outbox):
        members = people(6)
        made = gathered(members, ready=False)
        for person in members[:3]:
            prepare(person)
        members[3].put("users/me/wishlist", json={"items": IDEAS})  # no address
        members[4].post("users/me/addresses", json=ADDRESS)  # no wishlist
        members[4].put("users/me/wishlist", json={"items": IDEAS[:2]})
        assert [viewer(p, made)["needs"] for p in members[2:]] == [
            [], ["address"], ["wishlist"], ["wishlist", "address"],
        ]  # fmt: skip
        pass_time(made, "matching_at")
        tick(client)
        assert_ring(active_pairs(made), members[:3])
        assert client.get(f"exchanges/{made['slug']}").json()["member_count"] == 3
        for person in members[3:]:
            assert person.get("notifications").json()[0]["title"].startswith("You weren't matched")
            assert error(assignment(person, made)) == (403, "not_a_member")

    def test_too_few_ready_cancels_and_nobody_is_removed(self, client, people):
        members = people(4)
        made = gathered(members, ready=False)
        for person in members[:2]:
            prepare(person)
        pass_time(made, "matching_at")
        tick(client)
        assert (stored(made), stored(made, "cancel_reason")) == ("cancelled", "too_few_people")
        assert rows("SELECT DISTINCT status FROM exchange_members") == [("active",)]

    def test_an_address_outside_the_region_does_not_count(self, client, people):
        members = people(3)
        for person in members:
            person.patch("users/me", json={"state_code": "ML", "city": "Shillong"})
        made = gathered(members, ready=False, allowed_states=["ML"])
        prepare(members[0], state_code="KA", city="Bengaluru", pin_code="560001")
        assert viewer(members[0], made)["needs"] == ["address"]
        members[0].post("users/me/addresses", json=ADDRESS)
        seen = viewer(members[0], made)
        assert (seen["needs"], seen["destination"]["state_code"]) == ([], "ML")

    def test_blocked_people_are_never_matched(self, client, people):
        members = people(5)
        made = gathered(members)
        by = names(members)
        a, b, c, *_ = by
        by[a].post(f"users/{b}/block")
        by[c].post(f"users/{a}/block")
        pass_time(made, "matching_at")
        tick(client)
        pairs = active_pairs(made)
        assert_ring(pairs, members)
        assert not {(a, b), (b, a), (a, c), (c, a)} & set(pairs.items())

    def test_impossible_is_recorded_retried_then_cancelled(self, client, people):
        members = people(3)
        made = gathered(members)
        _a, b, _ = names(members)
        members[0].post(f"users/{b}/block")
        pass_time(made, "matching_at")
        for _ in range(3):
            tick(client)
        assert stored(made) == "review"
        assert rows("SELECT kind, status FROM match_runs") == [("initial", "failed")]
        assert rows("SELECT * FROM assignments") == rows("SELECT * FROM delivery_addresses") == []
        assert rows("SELECT DISTINCT status FROM exchange_members") == [("active",)]
        rows("UPDATE match_runs SET created_at = created_at - interval '25 hours'")
        tick(client)
        assert (stored(made), stored(made, "cancel_reason")) == ("cancelled", "no_match")
        assert "block" not in json.dumps(members[2].get("notifications").json()).lower()

    def test_unblocking_lets_a_stuck_exchange_match(self, client, people):
        members = people(3)
        made = gathered(members)
        _, b, _ = names(members)
        members[0].post(f"users/{b}/block")
        pass_time(made, "matching_at")
        tick(client)
        assert members[0].delete(f"users/{b}/block").status_code == 204
        tick(client)
        assert_ring(active_pairs(made), members)

    def test_a_late_match_still_leaves_time_to_send(self, client, people):
        members = people(3)
        made = gathered(members)
        pass_time(made, "dispatch_deadline", extra="2 days")
        tick(client)
        assert stored(made) == "matched"
        [(days, gap)] = rows(
            "SELECT extract(epoch FROM dispatch_deadline - now()) / 86400,"
            " extract(epoch FROM delivery_deadline - dispatch_deadline) / 86400 FROM exchanges"
        )
        assert 2.9 < days <= 3
        assert round(gap) == 9


class TestSecrecy:
    def test_the_santa_sees_what_they_need_and_no_more(self, client, people):
        members = people(3)
        made = matched(client, members)
        answer = assignment(members[0], made)
        seen = answer.json()
        assert [i["title"] for i in seen["wishlist"]["items"]] == ["Idea 1", "Idea 2", "Idea 3"]
        assert seen["destination"] == {"city": "Shillong", "state_code": "ML"}
        for secret in ("Hidden Lane", "9876543210", "793001", "Secret Name", "@example.com"):
            assert secret not in answer.text

    def test_no_endpoint_email_or_log_gives_a_pair_away(self, client, people, outbox, caplog):
        """Look at everything each person can read, for any trace of who has them."""
        members = people(5)
        with caplog.at_level(logging.DEBUG):
            made = matched(client, members)
            tick(client)
            admin = make_admin(members[0])
            admin.post(f"exchanges/{made['slug']}/match")
        pairs, by = active_pairs(made), names(members)
        for santa in pairs:
            sent = by[santa].post(f"exchanges/{made['slug']}/my-assignment/sent", json={"carrier": "dtdc"})
            assert sent.status_code == 200
        tick(client)
        reads = [
            "users/me", "users/me/wishlist", "users/me/addresses", "users/me/blocks", "notifications",
            "exchanges", "exchanges/mine", f"exchanges/{made['slug']}", f"exchanges/{made['slug']}/budgets",
            f"exchanges/{made['slug']}/results", f"exchanges/{made['slug']}/my-assignment",
            f"exchanges/{made['slug']}/members",
        ]  # fmt: skip
        known = {
            path.removeprefix("/api/v1/").replace("{slug}", made["slug"])
            for path, methods in app.openapi()["paths"].items()
            if "get" in methods
        }
        assert known - set(reads) == {
            "users/{username}",
            "health",
            "auth/google/start",
            "admin/overview",  # administrators only, and it names no pairs either
        }  # list new endpoints above
        ids = dict(
            rows("SELECT p.username, m.id::text FROM exchange_members m JOIN user_profiles p USING (user_id)")
        )
        for santa, recipient in pairs.items():
            for url in reads:
                answer = by[recipient].get(url)
                assert answer.status_code == 200, url
                for hidden in ids.values():
                    assert hidden not in answer.text
                if santa in answer.text:  # the member list names everyone, and says the same to all
                    if url == f"exchanges/{made['slug']}/my-assignment":
                        assert pairs[recipient] == santa
                    else:
                        everyone = {p.get(url).text.count(santa) for p in members}
                        assert len(everyone) == 1 or url in ("users/me",), url
            for mail in outbox.messages:
                assert santa not in mail["text"] + mail["html"] + mail["subject"]
        logged = " ".join(str(r.__dict__) for r in caplog.records if r.name.startswith("app"))
        assert "match run" in logged
        for name in by:
            assert name not in logged
            assert ids[name] not in logged

    def test_outsiders_learn_nothing(self, client, people):
        *members, outsider = people(4)
        made = matched(client, members)
        assert client.get(f"exchanges/{made['slug']}/my-assignment").status_code == 401
        assert error(assignment(outsider, made)) == (403, "not_a_member")
        for path in ("match", "rematch"):
            answer = members[0].post(f"exchanges/{made['slug']}/{path}", json={"reason": "I'm curious"})
            assert error(answer) == (404, "not_found")

    def test_before_matching_there_is_nothing_to_see(self, client, people):
        members = people(3)
        made = gathered(members)
        assert error(assignment(members[0], made)) == (404, "not_matched")
        assert error(members[0].post(f"exchanges/{made['slug']}/my-assignment/open")) == (404, "not_matched")

    def test_opening_the_parcel_is_remembered(self, client, people):
        members = people(3)
        made = matched(client, members)
        assert viewer(members[0], made)["parcel"] == "unopened"
        assert assignment(members[0], made).json()["opened"] is False
        for _ in range(2):
            assert members[0].post(f"exchanges/{made['slug']}/my-assignment/open").json()["opened"] is True
        assert viewer(members[0], made)["parcel"] == "opened"
        assert viewer(members[1], made)["parcel"] == "unopened"

    def test_the_address_is_a_sealed_copy_that_edits_do_not_change(self, client, people):
        members = people(3)
        made = matched(client, members)
        [address] = members[0].get("users/me/addresses").json()
        members[0].delete(f"users/me/addresses/{address['id']}")
        assert viewer(members[0], made)["destination"]["pin_code"] == "793001"
        copies = rows(
            "SELECT key_version, nonce, ciphertext, member_id, user_id FROM delivery_addresses"
            " JOIN exchange_members m ON m.id = member_id"
        )
        assert len(copies) == 3
        for version, nonce, sealed, member, user in copies:
            assert b"Hidden" not in bytes(sealed)
            private = get_address_cipher().decrypt(Sealed(version, bytes(nonce), bytes(sealed)), member, user)
            assert private["line1"] == "221 Hidden Lane"


class TestAfterMatching:
    def test_a_withdrawal_hands_the_recipient_to_the_leavers_santa(self, client, people):
        members = people(6)
        made = matched(client, members)
        before, by = active_pairs(made), names(members)
        gone = next(iter(by))
        santa = next(s for s, r in before.items() if r == gone)
        by[santa].post(f"exchanges/{made['slug']}/my-assignment/open")
        assert leave(by[gone], made).status_code == 204
        after = active_pairs(made)
        expected = {s: r for s, r in before.items() if s != gone} | {santa: before[gone]}
        assert after == expected
        assert viewer(by[santa], made)["parcel"] == "unopened"
        told = rows(
            "SELECT p.username FROM notifications n JOIN user_profiles p USING (user_id)"
            " WHERE kind = 'new_recipient'"
        )
        assert told == [(santa,)]  # the recipient isn't told that their Santa changed
        assert rows("SELECT status, withdrawal_reason FROM exchange_members WHERE status <> 'active'") == [
            ("withdrawn", "time")
        ]
        assert rows("SELECT count(*) FROM delivery_addresses") == [(5,)]
        assert rows("SELECT count(*) FROM assignments WHERE status = 'superseded'") == [(2,)]

    def test_a_reason_is_needed_once_matched(self, client, people):
        members = people(4)
        made = matched(client, members)
        answer = members[0].post(f"exchanges/{made['slug']}/leave")
        assert error(answer) == (422, "reason_needed")
        assert len(active_pairs(made)) == 4

    def test_the_obvious_repair_is_blocked(self, client, people):
        members = people(5)
        made = matched(client, members)
        before, by = active_pairs(made), names(members)
        gone = next(iter(by))
        santa = next(s for s, r in before.items() if r == gone)
        by[santa].post(f"users/{before[gone]}/block")
        leave(by[gone], made)
        after = active_pairs(made)
        assert after[santa] != before[gone]
        assert_ring(after, [p for name, p in by.items() if name != gone])

    def test_down_to_two_then_one(self, client, people):
        members = people(3)
        made = matched(client, members)
        leave(members[0], made)
        assert_ring(active_pairs(made), members[1:])
        assert stored(made) == "matched"
        leave(members[1], made)
        assert (stored(made), stored(made, "cancel_reason")) == ("cancelled", "too_few_people")
        assert active_pairs(made) == {}
        assert rows("SELECT count(*) FROM delivery_addresses") == [(0,)]
        assert "cancelled" in members[2].get("notifications").json()[0]["title"]

    def test_several_people_withdraw_at_once(self, client, people):
        members = people(10)
        made = matched(client, members)
        with ThreadPoolExecutor(5) as pool:
            answers = list(pool.map(lambda p: leave(p, made), members[:5]))
        assert {a.status_code for a in answers} == {204}
        assert_ring(active_pairs(made), members[5:])

    def test_deleting_an_account_repairs_the_match(self, client, people, make_user):
        person = make_user()
        members = [*people(4), person]
        made = matched(client, members)
        assert person.post("users/me/delete", json={"password": PASSWORD}).status_code == 204
        assert_ring(active_pairs(made), members[:4])
        for table in ("wishlists", "delivery_addresses", "notifications"):
            assert len(rows(f"SELECT * FROM {table}")) >= 4
        assert rows("SELECT count(*) FROM wishlists") == [(4,)]
        assert rows("SELECT count(*) FROM delivery_addresses") == [(4,)]

    def test_deleting_an_account_while_matching(self, client, people, make_user):
        person = make_user()
        members = [*people(5), person]
        made = gathered(members)
        pass_time(made, "matching_at")
        with ThreadPoolExecutor(2) as pool:
            gone = pool.submit(lambda: person.post("users/me/delete", json={"password": PASSWORD}))
            ran = pool.submit(lambda: tick(client))
        assert (gone.result().status_code, ran.result().status_code) == (204, 200)
        tick(client)
        assert_ring(active_pairs(made), members[:5])

    def test_blocking_your_match_parts_you_quietly(self, client, people):
        members = people(6)
        made = matched(client, members)
        before, by = active_pairs(made), names(members)
        recipient = next(iter(by))
        santa = next(s for s, r in before.items() if r == recipient)
        stranger = next(n for n in by if n not in (santa, recipient, before[recipient]))
        answers = [by[recipient].post(f"users/{n}/block") for n in (stranger, santa)]
        assert [(a.status_code, a.text) for a in answers] == [(204, ""), (204, "")]
        after = active_pairs(made)
        assert after[santa] != recipient
        assert_ring(after, members)

    def test_blocking_when_no_repair_exists_keeps_everyone_else(self, client, people):
        members = people(3)
        made = matched(client, members)
        _a, b, _ = names(members)
        # Three people in one ring: a block between any two leaves no way for all to give and receive.
        assert members[0].post(f"users/{b}/block").status_code == 204
        assert_ring(active_pairs(made), members)
        assert rows("SELECT kind, status FROM match_runs ORDER BY created_at") == [
            ("initial", "succeeded"), ("repair", "failed"),
        ]  # fmt: skip

    def test_admin_rematch_is_recorded(self, client, people):
        members = people(5)
        made = matched(client, members)
        admin = make_admin(members[0])
        url = f"exchanges/{made['slug']}/rematch"
        assert admin.post(url, json={"reason": ""}).status_code == 422
        answer = admin.post(url, json={"reason": "Two people asked not to meet"})
        assert answer.json() == {"status": "matched", "participant_count": 5}
        assert_ring(active_pairs(made), members)
        assert rows(
            "SELECT reason FROM match_runs WHERE kind = 'admin_rematch' AND triggered_by IS NOT NULL"
        ) == [("Two people asked not to meet",)]


class TestWishlist:
    def test_saves_and_replaces(self, people):
        [person] = people(1)
        empty = {"items": [], "avoid": "", "note": ""}
        assert person.get("users/me/wishlist").json() == empty
        data = {
            "items": [{"title": "  A   notebook ", "url": "example.com/a%20b", "note": "Dotted"}],
            "avoid": "Nut allergy.", "note": "",
        }  # fmt: skip
        saved = person.put("users/me/wishlist", json=data).json()
        assert saved["items"] == [
            {"title": "A notebook", "url": "https://example.com/a%20b", "note": "Dotted"}
        ]
        assert person.put("users/me/wishlist", json=empty).json() == empty

    @pytest.mark.parametrize(
        "url",
        ["http://example.com", "javascript:alert(1)", "https://", "https://localhost/x", "https://127.0.0.1/",
         "https://user:pw@example.com", "https://example.com:8080/", "https://exa mple.com", "ftp://example.com",
         "https://example.com/" + "a" * 1000, 'https://example.com/"onclick="x'],
    )  # fmt: skip
    def test_refuses_unsafe_links(self, people, url):
        [person] = people(1)
        answer = person.put("users/me/wishlist", json={"items": [{"title": "Thing", "url": url}]})
        assert answer.status_code == 422
        assert "items.0.url" in answer.json()["error"]["fields"]

    def test_at_most_five(self, people):
        [person] = people(1)
        assert person.put("users/me/wishlist", json={"items": IDEAS * 2}).status_code == 422

    def test_cannot_be_emptied_while_a_santa_uses_it(self, client, people):
        members = people(3)
        made = matched(client, members)
        assert error(members[0].put("users/me/wishlist", json={"items": IDEAS[:2]})) == (
            409,
            "wishlist_in_use",
        )
        better = [*IDEAS, {"title": "A kite"}]
        assert members[0].put("users/me/wishlist", json={"items": better}).status_code == 200
        santa = next(p for p in members if len(assignment(p, made).json()["wishlist"]["items"]) == 4)
        assert santa is not members[0]


class TestBlocks:
    def test_list_and_undo(self, people):
        a, b = people(2)
        name = me(b)["username"]
        for _ in range(2):
            assert a.post(f"users/{name}/block").status_code == 204
        assert [p["username"] for p in a.get("users/me/blocks").json()] == [name]
        assert b.get("users/me/blocks").json() == []
        assert a.delete(f"users/{name}/block").status_code == 204
        assert a.get("users/me/blocks").json() == []

    def test_not_yourself_or_nobody(self, people):
        [a] = people(1)
        assert a.post(f"users/{me(a)['username']}/block").status_code == 422
        assert a.post("users/nobody_here/block").status_code == 404

    def test_blocking_each_other_at_once(self, client, people):
        members = people(5)
        made = matched(client, members)
        a, b, *_ = names(members)
        with ThreadPoolExecutor(2) as pool:
            answers = list(
                pool.map(lambda x: x[0].post(f"users/{x[1]}/block"), [(members[0], b), (members[1], a)])
            )
        assert {r.status_code for r in answers} == {204}
        pairs = active_pairs(made)
        assert_ring(pairs, members)
        assert pairs[a] != b
        assert pairs[b] != a


class TestNews:
    def test_result_then_match(self, client, people, outbox):
        members = people(3)
        made = gathered(members)
        for person in members:
            vote(person, made, 500)
        pass_time(made, "voting_deadline")
        assert tick(client).json() == {"exchanges_advanced": 1, "emails_sent": 3}
        assert outbox.messages[0]["subject"] == "The budget is ₹500"
        pass_time(made, "matching_at")
        assert tick(client).json()["emails_sent"] == 3
        assert tick(client).json()["emails_sent"] == 0
        text = outbox.messages[-1]["text"]
        assert f"/exchanges/{made['slug']}/assignment" in text
        [newest, older] = members[0].get("notifications").json()
        assert (newest["title"], newest["is_read"]) == ("Your parcel is ready to open", False)
        members[0].post("notifications/read", json={"until": older["created_at"]})
        assert [n["is_read"] for n in members[0].get("notifications").json()] == [False, True]
        assert not any(n["is_read"] for n in members[1].get("notifications").json())

    def test_reminders_twice_and_only_if_needed(self, client, people):
        members = people(3)
        made = gathered(members, ready=False)
        prepare(members[0])
        count = "SELECT count(*) FROM notifications WHERE kind = 'reminder'"
        pass_time(made, "voting_deadline")
        rows("UPDATE exchanges SET matching_at = now() + interval '49 hours'")
        tick(client)
        assert rows(count) == [(0,)]
        for hours, expected in ((47, 2), (13, 2), (11, 4), (1, 4)):
            rows(
                "UPDATE exchanges SET voting_deadline = now() - interval '3 days',"
                " join_deadline = now() - interval '4 days',"
                " matching_at = now() + make_interval(hours => :h)",
                h=hours,
            )
            tick(client)
            tick(client)
            assert rows(count) == [(expected,)]

    def test_a_cancelled_exchange_tells_everyone_but_whoever_did_it(self, client, people):
        members = people(3)
        made = gathered(members, ready=False)
        assert members[0].post(f"exchanges/{made['slug']}/cancel").status_code in (200, 204)
        assert members[0].get("notifications").json() == []
        assert "cancelled" in members[1].get("notifications").json()[0]["title"]

    def test_failed_emails_are_tried_again_later(self, client, people, outbox, monkeypatch):
        members = people(3)
        made = gathered(members)
        real, broken = outbox.send, {"on": True}

        def send(*args, **kwargs):
            if broken["on"]:
                raise OSError("no network")
            real(*args, **kwargs)

        monkeypatch.setattr(outbox, "send", send)
        pass_time(made, "matching_at")
        assert tick(client).json()["emails_sent"] == 0
        broken["on"] = False
        assert tick(client).json()["emails_sent"] == 0  # not before the delay is over
        rows("UPDATE notifications SET next_attempt_at = now()")
        assert tick(client).json()["emails_sent"] == 3

    def test_simultaneous_runs_send_each_email_once(self, client, people, outbox, monkeypatch):
        real = outbox.send

        def slow_send(*args, **kwargs):
            time.sleep(0.03)  # long enough for the other runs to reach the same email
            real(*args, **kwargs)

        monkeypatch.setattr(outbox, "send", slow_send)
        matched_with = people(6)
        made = gathered(matched_with)
        pass_time(made, "matching_at")
        client.get(f"exchanges/{made['slug']}")  # matches and queues the emails without sending them
        with ThreadPoolExecutor(4) as pool:
            list(pool.map(lambda _: tick(client), range(4)))
        tick(client)
        assert len(outbox.messages) == len({m["to"] for m in outbox.messages}) == 6

    def test_out_of_date_news_is_not_emailed(self, client, people, outbox):
        members = people(3)
        made = gathered(members)
        pass_time(made, "voting_deadline")
        client.get(f"exchanges/{made['slug']}")  # decides the budget and queues the email
        members[0].post(f"exchanges/{made['slug']}/leave")
        pass_time(made, "matching_at")
        tick(client)
        assert {m["subject"] for m in outbox.messages} == {"Book Lovers Secret Santa is cancelled"}


def test_joined_but_unmatched_members_need_nothing_from_a_new_exchange(people):
    a, b = people(2)
    made = create(a)
    assert join(b, made).status_code in (200, 201)
    assert viewer(b, made)["needs"] == ["wishlist", "address"]
    assert viewer(b, made)["parcel"] == "none"
