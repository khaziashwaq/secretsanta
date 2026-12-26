"""Posting, receiving, problems, backup Santas, reports and the admin area."""

from concurrent.futures import ThreadPoolExecutor

import pytest

from tests.helpers import active_pairs, assignment, matched, rows
from tests.integration.test_exchanges import error, tick
from tests.integration.test_matching import leave, make_admin, names, viewer

SENT = {"carrier": "india_post", "tracking_number": "ek 123456789 in"}


def post(person, made, path, **body):
    return person.post(f"exchanges/{made['slug']}/{path}", json=body)


def send(person, made, kind="primary"):
    answer = person.post(f"exchanges/{made['slug']}/my-assignment/sent?kind={kind}", json=SENT)
    assert answer.status_code == 200, answer.text
    return answer.json()


def shift(made, days):
    """Make it `days` days later for one matched exchange."""
    columns = ["join_deadline", "voting_deadline", "matching_at", "dispatch_deadline", "delivery_deadline"]
    moved = ", ".join(f"{c} = {c} - make_interval(days => :d)" for c in columns)
    rows(f"UPDATE exchanges SET {moved} WHERE slug = :s RETURNING 1", d=days, s=made["slug"])
    rows("UPDATE assignments SET created_at = created_at - make_interval(days => :d) RETURNING 1", d=days)


def after_send_by(made, days=4):
    [(left,)] = rows(
        "SELECT ceil(extract(epoch FROM dispatch_deadline - now()) / 86400)::int"
        " FROM exchanges WHERE slug = :s",
        s=made["slug"],
    )
    shift(made, left + days)


def volunteer(person, made):
    assert person.put(f"exchanges/{made['slug']}/volunteer", json={"volunteer": True}).status_code == 200


def status(made):
    return rows("SELECT status FROM exchanges WHERE slug = :s", s=made["slug"])[0][0]


def titles(person):
    return [n["title"] for n in person.get("notifications").json()]


@pytest.fixture
def trio(client, people):
    members = people(3)
    made = matched(client, members)
    return made, members, active_pairs(made), names(members)


class TestSending:
    def test_from_matched_to_finished(self, client, trio):
        made, members, _pairs, _by = trio
        for person in members:
            send(person, made)
        for person in members:
            assert viewer(person, made)["incoming"]["state"] == "sent"
            assert status(made) == "matched"
            answer = post(person, made, "received", thank_you="It's lovely.")
            assert answer.json()["viewer"]["incoming"]["state"] == "received"
        assert status(made) == "completed"
        assert rows("SELECT count(*) FROM delivery_addresses") == [(0,)]
        shipment = assignment(members[0], made).json()["shipment"]
        assert (shipment["thank_you"], shipment["tracking_number"]) == ("It's lovely.", "EK123456789IN")
        assert assignment(members[0], made).json()["destination"] is None
        assert error(post(members[0], made, "my-assignment/address")) == (409, "too_late")

    def test_only_the_santa_opens_the_address_and_it_is_recorded(self, client, trio, people):
        made, members, _pairs, _by = trio
        santa = members[0]
        address = post(santa, made, "my-assignment/address").json()
        assert (address["line1"], address["phone"]) == ("221 Hidden Lane", "9876543210")
        assert rows("SELECT action FROM audit_logs") == [("address_opened",)]
        [outsider] = people(1)
        assert error(post(outsider, made, "my-assignment/address")) == (403, "not_a_member")
        assert client.post(f"exchanges/{made['slug']}/my-assignment/address").status_code == 401
        # The parcel page alone never contains it.
        assert "Hidden" not in assignment(santa, made).text

    def test_the_recipient_learns_nothing_about_the_sender(self, trio):
        made, _members, pairs, by = trio
        santa, recipient = next(iter(pairs.items()))
        send(by[santa], made)
        page = by[recipient].get(f"exchanges/{made['slug']}")
        assert set(page.json()["viewer"]["incoming"]) == {
            "state", "sent_at", "may_report_missing", "problem_open",
        }  # fmt: skip
        for text in (page.text, by[recipient].get("notifications").text):
            assert "EK123456789IN" not in text
            assert "india_post" not in text
        assert "A box is on its way to you" in titles(by[recipient])

    def test_sending_twice_corrects_the_number(self, trio):
        made, members, *_ = trio
        with ThreadPoolExecutor(5) as pool:
            assert len(list(pool.map(lambda _: send(members[0], made), range(5)))) == 5
        changed = post(members[0], made, "my-assignment/sent", carrier="dtdc", tracking_number="D12345678")
        assert changed.json()["shipment"]["tracking_number"] == "D12345678"
        assert rows("SELECT count(*) FROM shipments") == [(1,)]
        assert rows("SELECT count(*) FROM notifications WHERE kind = 'gift_sent'") == [(1,)]
        bad = post(members[0], made, "my-assignment/sent", carrier="dtdc", tracking_number="<b>")
        assert bad.status_code == 422

    def test_cannot_receive_before_it_is_sent(self, trio):
        made, members, *_ = trio
        assert error(post(members[0], made, "received")) == (409, "not_sent")
        assert error(post(members[0], made, "problem", kind="damaged")) == (409, "not_sent")

    def test_postage_is_for_this_route(self, client, people):
        members = people(3)
        made = matched(client, members)
        bands = assignment(members[0], made).json()["postage"]
        assert [(b["max_weight_grams"], b["from_paise"], b["to_paise"]) for b in bands] == [
            (500, 7600, 7600),
            (1000, 10100, 10100),
        ]


class TestAfterSomeHaveSent:
    def test_a_sent_gift_is_never_rematched(self, client, people):
        members = people(5)
        made = matched(client, members)
        before, by = active_pairs(made), names(members)
        santa = next(iter(by))
        send(by[santa], made)
        gone = next(n for n in by if n not in (santa, before[santa]))
        leave(by[gone], made)
        after = active_pairs(made)
        assert after[santa] == before[santa]
        assert set(after) == set(after.values()) == by.keys() - {gone}
        admin = make_admin(by[santa])
        assert error(post(admin, made, "rematch", reason="Someone asked")) == (409, "gifts_sent")

    def test_someone_who_has_sent_cannot_withdraw(self, trio):
        made, members, *_ = trio
        send(members[0], made)
        assert error(leave(members[0], made)) == (409, "already_sent")

    def test_the_recipient_of_a_sent_gift_leaves(self, client, people):
        members = people(4)
        made = matched(client, members)
        pairs, by = active_pairs(made), names(members)
        santa, gone = next(iter(pairs.items()))
        send(by[santa], made)
        leave(by[gone], made)
        # Their own recipient loses a Santa, and the one who has sent can't be given another person.
        orphan = pairs[gone]
        assert orphan not in active_pairs(made).values()
        volunteer(by[santa], made)
        kept = rows("SELECT kind FROM assignments WHERE status = 'active' ORDER BY kind")
        assert kept.count(("backup",)) == (1 if orphan != santa else 0)


class TestBackups:
    def test_a_volunteer_steps_in(self, client, people, outbox):
        members = people(4)
        made = matched(client, members)
        pairs, by = active_pairs(made), names(members)
        lazy = next(iter(pairs))
        others = [p for n, p in by.items() if n != lazy]
        helper = next(p for n, p in by.items() if n not in (lazy, pairs[lazy]))
        volunteer(helper, made)
        for person in others:
            send(person, made)
        after_send_by(made)
        tick(client)
        assert viewer(helper, made)["backup_parcel"] == "unopened"
        assert viewer(by[lazy], made)["parcel"] == "none"
        second = helper.get(f"exchanges/{made['slug']}/my-assignment?kind=backup").json()
        assert second["recipient"]["username"] == pairs[lazy]
        assert "Could you be someone's backup sender?" in titles(helper)
        assert "Your box will take a little longer" in titles(by[pairs[lazy]])
        address = helper.post(f"exchanges/{made['slug']}/my-assignment/address?kind=backup")
        assert address.json()["line1"] == "221 Hidden Lane"
        tick(client)
        assert rows("SELECT count(*) FROM assignments WHERE kind = 'backup'") == [(1,)]
        send(helper, made, "backup")
        for person in members:
            assert post(person, made, "received").status_code == 200
        assert status(made) == "completed"

    def test_without_volunteers_an_administrator_is_asked(self, client, trio):
        made, _members, pairs, by = trio
        lazy = next(iter(pairs))
        for name, person in by.items():
            if name != lazy:
                send(person, made)
        after_send_by(made)
        tick(client)
        tick(client)
        assert rows("SELECT kind FROM problems") == [("no_santa",)]
        # Volunteering later settles it.
        volunteer(next(p for n, p in by.items() if n not in (lazy, pairs[lazy])), made)
        assert rows("SELECT resolution FROM problems") == [("A backup sender took over.",)]

    def test_no_gift_for_someone_who_sent_none(self, client, trio):
        made, members, _pairs, _by = trio
        for person in members:
            volunteer(person, made)
        after_send_by(made)
        tick(client)
        assert rows("SELECT count(*) FROM assignments WHERE kind = 'backup'") == [(0,)]

    def test_blocked_people_are_never_each_others_backup(self, client, trio):
        made, _members, pairs, by = trio
        lazy = next(iter(pairs))
        left_out = by[pairs[lazy]]
        helper = next(n for n in by if n not in (lazy, pairs[lazy]))
        send(by[helper], made)
        send(left_out, made)
        left_out.post(f"users/{helper}/block")
        volunteer(by[helper], made)
        after_send_by(made)
        tick(client)
        assert rows("SELECT count(*) FROM assignments WHERE kind = 'backup'") == [(0,)]

    def test_reminders_come_once_before_the_deadline(self, client, trio):
        made, members, *_ = trio
        after_send_by(made, days=-1)
        send(members[0], made)
        for _ in range(2):
            tick(client)
        assert rows("SELECT count(*) FROM notifications WHERE kind = 'send_reminder'") == [(2,)]
        assert status(made) == "matched"

    def test_an_exchange_ends_even_if_nobody_says_it_arrived(self, client, trio):
        made, members, *_ = trio
        for person in members:
            send(person, made)
        shift(made, 90)
        tick(client)
        assert status(made) == "completed"


class TestProblemsAndReports:
    def test_a_missing_gift_is_replaced_by_an_administrator(self, client, people):
        members = people(4)
        made = matched(client, members)
        pairs, by = active_pairs(made), names(members)
        for person in members:
            send(person, made)
        victim, santa = by[pairs[next(iter(pairs))]], next(iter(pairs))
        assert error(post(victim, made, "problem", kind="missing")) == (409, "too_early")
        shift(made, 40)
        assert viewer(victim, made)["incoming"]["may_report_missing"] is True
        assert post(victim, made, "problem", kind="missing", details="Nothing came.").status_code == 200
        assert error(post(victim, made, "problem", kind="damaged")) == (409, "already_reported")
        rows("UPDATE exchanges SET delivery_deadline = now() + interval '9 days' RETURNING 1")
        helper = next(p for n, p in by.items() if n not in (santa, pairs[santa]))
        volunteer(helper, made)
        admin = make_admin(by[santa])
        [problem] = admin.get("admin/overview").json()["problems"]
        assert (problem["kind"], problem["details"]) == ("missing", "Nothing came.")
        url = f"admin/problems/{problem['id']}/resolve"
        assert admin.post(url, json={"action": "find_backup", "reason": ""}).status_code == 422
        assert (
            admin.post(url, json={"action": "find_backup", "reason": "Lost in the post"}).status_code == 204
        )
        assert viewer(helper, made)["backup_parcel"] == "unopened"
        assert viewer(victim, made)["incoming"]["state"] == "waiting"
        assert error(admin.post(url, json={"action": "close", "reason": "Lost again"})) == (404, "not_found")
        assert ("closed_problem",) in rows("SELECT action FROM audit_logs")

    def test_reporting_and_suspending(self, client, people, make_user):
        members = people(4)
        made = matched(client, members)
        by = names(members)
        bad = next(iter(by))
        reporter, admin = members[-2], members[-1]
        assert (
            reporter.post("reports", json={"username": bad, "details": "Sent me rude messages."}).status_code
            == 204
        )
        make_admin(admin)
        [report] = admin.get("admin/overview").json()["reports"]
        assert report["person"]["username"] == bad
        answer = admin.post(
            f"admin/reports/{report['id']}/resolve",
            json={"action": "suspend_person", "reason": "Broke the rules"},
        )
        assert answer.status_code == 204
        assert by[bad].get("users/me").status_code == 401
        assert bad not in active_pairs(made)
        assert len(active_pairs(made)) == 3
        assert {a for (a,) in rows("SELECT action FROM audit_logs")} == {"suspended", "closed_report"}

    def test_cancelling_a_reported_exchange(self, client, trio):
        made, members, *_ = trio
        members[1].post("reports", json={"exchange_slug": made["slug"], "details": "This looks like a scam."})
        admin = make_admin(members[0])
        [report] = admin.get("admin/overview").json()["reports"]
        body = {"action": "cancel_exchange", "reason": "It was a scam"}
        assert admin.post(f"admin/reports/{report['id']}/resolve", json=body).status_code == 204
        assert (status(made), titles(members[1])[0]) == ("cancelled", titles(members[2])[0])

    def test_a_report_needs_one_real_subject(self, people):
        [person] = people(1)
        for subject in ({}, {"username": "nobody-here"}, {"username": "a", "exchange_slug": "b"}):
            assert (
                person.post("reports", json={**subject, "details": "Something is wrong."}).status_code == 404
            )

    def test_members_cannot_see_the_admin_area(self, client, people):
        [person] = people(1)
        assert error(person.get("admin/overview")) == (404, "not_found")
        assert client.get("admin/overview").status_code == 401
        nothing = "00000000-0000-0000-0000-000000000000"
        for what in ("reports", "problems"):
            answer = person.post(
                f"admin/{what}/{nothing}/resolve", json={"action": "close", "reason": "curious"}
            )
            assert error(answer) == (404, "not_found")


def test_each_volunteer_is_asked_only_once(client, people):
    """Two people lose their Santa one after the other, and only one person has offered to help."""
    members = people(5)
    made = matched(client, members)
    pairs, by = active_pairs(made), names(members)
    lazy = next(iter(pairs))
    victim = by[pairs[lazy]]
    helper = next(n for n in by if n not in (lazy, pairs[lazy]))
    volunteer(by[helper], made)
    for name, person in by.items():
        if name != lazy:
            send(person, made)
    after_send_by(made)
    tick(client)
    send(by[helper], made, "backup")
    # Someone else's gift is then lost.
    santa, other = next(
        (s, r) for s, r in pairs.items() if s not in (lazy, helper) and r not in (helper, lazy)
    )
    assert post(by[other], made, "problem", kind="damaged").status_code == 200
    admin = make_admin(victim)
    [problem] = admin.get("admin/overview").json()["problems"]
    body = {"action": "find_backup", "reason": "It was smashed"}
    assert admin.post(f"admin/problems/{problem['id']}/resolve", json=body).status_code == 204
    assert rows("SELECT count(*) FROM assignments WHERE kind = 'backup'") == [(1,)]
    assert rows("SELECT kind FROM problems WHERE resolved_at IS NULL") == [("no_santa",)]
    # The Santa whose gift was lost still did their part, and still sees it.
    assert viewer(by[santa], made)["parcel"] == "sent"
