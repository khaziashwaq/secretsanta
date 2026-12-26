"""Packing before matching, the public guessing wall, and records of who sent what."""

import base64
import io
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

import pytest
from PIL import Image

from app.admin import main as admin_command
from tests.conftest import PASSWORD
from tests.helpers import active_pairs, gathered, matched, me, pack, picture, rows
from tests.integration.test_exchanges import create, error, join, pass_time, tick
from tests.integration.test_matching import leave, make_admin, names, viewer
from tests.integration.test_sending import after_send_by, post, send, titles


def review(admin, box_id, action="approve"):
    return admin.post(f"admin/boxes/{box_id}/review", json={"action": action})


def box_of(person, made):
    return viewer(person, made)["box"]


@pytest.fixture
def arrived(client, people):
    """Three people matched, with the first one's box approved, posted and received."""
    members = people(3)
    made = gathered(members)
    box = box_of(members[0], made)
    admin = make_admin(people(1)[0])
    assert review(admin, box["id"]).status_code == 204
    pass_time(made, "matching_at")
    tick(client)
    by = names(members)
    packer = me(members[0])["username"]
    send(members[0], made)
    receiver = by[active_pairs(made)[packer]]
    return made, members, box["id"], receiver, admin


class TestPacking:
    def test_pack_change_and_keep_the_photo(self, people):
        members = people(2)
        made = create(members[0])
        assert error(pack(members[1], made)) == (403, "not_a_member")
        assert error(pack(members[0], made, photo=None)) == (422, "invalid_input")
        assert viewer(members[0], made)["needs"] == ["box", "address"]
        first = pack(members[0], made).json()["viewer"]
        assert first["needs"] == ["address"]
        assert (first["box"]["city"], first["box"]["has_photo"]) == ("Shillong", True)
        [(photo,)] = rows("SELECT photo FROM boxes")
        again = pack(members[0], made, photo=None, clue="New clue").json()["viewer"]["box"]
        assert (again["id"], again["clue"]) == (first["box"]["id"], "New clue")
        assert rows("SELECT photo FROM boxes") == [(photo,)]
        assert members[0].get(f"exchanges/{made['slug']}/members").text.count("clue") == 0
        join(members[1], made)
        assert viewer(members[1], made)["box"] is None

    def test_a_photo_loses_its_hidden_details_and_is_turned_upright(self, people):
        [person] = people(1)
        made = create(person)
        exif = Image.Exif()
        exif[0x0112], exif[0x010F] = 6, "SecretCamera"
        exif.get_ifd(0x8825)[1] = "N"
        assert pack(person, made, photo=picture((3000, 1500), exif=exif)).status_code == 200
        [(raw,)] = rows("SELECT photo FROM boxes")
        kept = Image.open(io.BytesIO(raw))
        assert (kept.size, kept.format, dict(kept.getexif())) == ((600, 1200), "JPEG", {})
        assert b"SecretCamera" not in raw

    @pytest.mark.parametrize(
        "photo",
        ["not base64!", base64.b64encode(b"<svg onload=alert(1)>").decode(), picture((100, 900)),
         picture((6000, 5000), "PNG"), picture()[:400], picture((400, 400), "GIF")],
    )  # fmt: skip
    def test_refuses_what_is_not_a_usable_photo(self, people, photo):
        [person] = people(1)
        made = create(person)
        assert error(pack(person, made, photo=photo)) == (422, "invalid_photo")
        assert rows("SELECT * FROM boxes") == []

    @pytest.mark.parametrize("kind", ["PNG", "WEBP"])
    def test_other_formats_become_jpeg(self, people, kind):
        [person] = people(1)
        made = create(person)
        assert pack(person, made, photo=picture(kind=kind)).status_code == 200

    def test_too_late_once_matched(self, client, people):
        members = people(3)
        made = matched(client, members)
        assert error(pack(members[0], made)) == (409, "too_late")

    def test_leaving_or_being_taken_out_forgets_the_box(self, client, people):
        members = people(5)
        made = gathered(members)
        leave(members[4], made)
        address = members[3].get("users/me/addresses").json()[0]["id"]
        members[3].delete(f"users/me/addresses/{address}")
        pass_time(made, "matching_at")
        tick(client)
        assert rows("SELECT count(*) FROM boxes") == [(3,)]


class TestReview:
    def test_a_photo_that_is_not_a_box_goes_back(self, client, people, outbox):
        members = people(3)
        made = gathered(members)
        box = box_of(members[1], made)["id"]
        assert error(review(members[1], box)) == (404, "not_found")
        admin = make_admin(people(1)[0])
        queue = admin.get("admin/overview").json()["boxes"]
        assert len(queue) == 3
        assert all(row["can_send_back"] for row in queue)
        assert admin.get(f"boxes/{box}/photo").status_code == 200
        assert review(admin, box, "send_back").status_code == 204
        assert viewer(members[1], made)["needs"] == ["box"]
        assert "Please photograph your box again" in titles(members[1])
        assert len(admin.get("admin/overview").json()["boxes"]) == 2
        assert error(review(admin, box)) == (404, "not_found")

    def test_cannot_go_back_after_matching(self, client, people):
        members = people(3)
        made = matched(client, members)
        box = box_of(members[0], made)["id"]
        admin = make_admin(people(1)[0])
        assert error(review(admin, box, "send_back")) == (409, "too_late")
        assert review(admin, box, "keep_private").status_code == 204

    def test_changing_a_box_means_looking_again(self, people):
        [person, other] = people(2)
        made = create(person)
        pack(person, made)
        review(make_admin(other), box_of(person, made)["id"])
        pack(person, made, photo=None, clue="Call me on 98765")
        assert rows("SELECT review FROM boxes") == [("pending",)]


class TestWall:
    def test_a_box_appears_only_once_it_has_arrived(self, client, arrived):
        made, members, box, receiver, _ = arrived
        assert client.get("boxes").json()["items"] == []
        for path in (f"boxes/{box}", f"boxes/{box}/photo"):
            assert client.get(path).status_code == 404
        assert client.post(f"boxes/{box}/guess", json={"state_code": "ML"}).status_code == 404
        assert client.get("boxes/map").json() == {"total": 0, "states": []}
        assert members[0].get(f"boxes/{box}/photo").headers["cache-control"] == "private, no-store"
        assert members[1].get(f"boxes/{box}/photo").status_code == 404

        assert post(receiver, made, "received").status_code == 200
        [shown] = client.get("boxes").json()["items"]
        assert set(shown) == {"id", "clue", "arrived_at", "choices", "guesses"}
        assert (shown["id"], shown["clue"]) == (box, "It rains here.")
        assert "ML" in shown["choices"]
        assert len(set(shown["choices"])) == 4
        assert client.get(f"boxes/{box}").json() == shown
        assert "Shillong" not in client.get("boxes").text
        photo = client.get(f"boxes/{box}/photo")
        assert (photo.headers["content-type"], photo.content[:2]) == ("image/jpeg", b"\xff\xd8")
        assert client.get("boxes/map").json() == {"total": 1, "states": [{"state_code": "ML", "boxes": 1}]}

    def test_guessing(self, client, arrived):
        made, _, box, receiver, _ = arrived
        post(receiver, made, "received")
        wrong = client.post(f"boxes/{box}/guess", json={"state_code": "KA"}).json()
        assert wrong == {
            "correct": False, "city": "Shillong", "state_code": "ML", "guesses": 1, "right_guesses": 0,
        }  # fmt: skip
        with ThreadPoolExecutor(8) as pool:
            jobs = [
                pool.submit(client.post, f"boxes/{box}/guess", json={"state_code": "ML"}) for _ in range(20)
            ]
            assert {j.result().status_code for j in jobs} == {200}
        last = client.post(f"boxes/{box}/guess", json={"state_code": "ML"}).json()
        assert (last["guesses"], last["right_guesses"]) == (22, 21)

    @pytest.mark.parametrize("why", ["packer said no", "not checked", "kept private"])
    def test_stays_off_the_wall(self, client, arrived, why):
        made, _, box, receiver, admin = arrived
        if why == "packer said no":
            rows("UPDATE boxes SET is_public = false")
        elif why == "not checked":
            rows("UPDATE boxes SET review = 'pending'")
        else:
            review(admin, box, "keep_private")
        post(receiver, made, "received")
        assert client.get("boxes").json()["items"] == []
        assert client.get(f"boxes/{box}/photo").status_code == 404
        assert client.get("boxes/map").json()["total"] == 1

    def test_pages(self, client, people):
        members = people(15)
        made = gathered(members, max_participants=20)
        rows("UPDATE boxes SET review = 'approved'")
        pass_time(made, "matching_at")
        tick(client)
        for person in members:
            send(person, made)
        for person in members:
            post(person, made, "received")
        first = client.get("boxes").json()
        second = client.get("boxes", params={"cursor": first["next_cursor"]}).json()
        ids = [b["id"] for b in first["items"] + second["items"]]
        assert (len(first["items"]), len(set(ids)), second["next_cursor"]) == (12, 15, None)
        assert error(client.get("boxes?cursor=nonsense")) == (422, "invalid_input")

    def test_when_an_exchange_ends_private_photos_are_erased(self, client, people):
        members = people(3)
        made = gathered(members)
        rows("UPDATE boxes SET review = 'approved'")
        pack(members[0], made, photo=None, is_public=False)
        pass_time(made, "matching_at")
        tick(client)
        for person in members:
            send(person, made)
        for person in members:
            post(person, made, "received")
        assert rows("SELECT status FROM exchanges") == [("completed",)]
        assert rows("SELECT is_public, photo IS NULL, clue = '' FROM boxes ORDER BY 1") == [
            (False, True, True), (True, False, False), (True, False, False),
        ]  # fmt: skip
        assert client.get("boxes/map").json()["total"] == 3

    def test_deleting_an_account_takes_its_box_down(self, client, make_user, people, outbox):
        packer = make_user("packer@example.com")
        members = [packer, *people(2)]
        made = gathered(members)
        rows("UPDATE boxes SET review = 'approved'")
        pass_time(made, "matching_at")
        tick(client)
        for person in members:
            send(person, made)
        for person in members:
            post(person, made, "received")
        assert len(client.get("boxes").json()["items"]) == 3
        assert packer.post("users/me/delete", json={"password": PASSWORD}).status_code == 204
        assert len(client.get("boxes").json()["items"]) == 2

    def test_a_cancelled_exchange_keeps_no_photos(self, people):
        members = people(3)
        made = gathered(members)
        assert members[0].post(f"exchanges/{made['slug']}/cancel").status_code == 200
        assert rows("SELECT * FROM boxes") == []


class TestRecord:
    def test_someone_who_never_sent_cannot_join_again_until_forgiven(self, client, people):
        members = people(3)
        made = matched(client, members)
        sent = members[1:]
        for person in sent:
            send(person, made)
        after_send_by(made)
        tick(client)
        nextone = create(people(1)[0])
        assert error(join(members[0], nextone)) == (403, "owes_a_box")
        assert viewer(members[0], nextone)["join_block"] == "owes_a_box"
        assert join(members[1], nextone).status_code in (200, 201)

        # Nothing shows on a profile while the exchange runs, because it could name a sender.
        profile = f"users/{me(members[0])['username']}"
        assert client.get(profile).json()["boxes_missed"] == 0
        rows("UPDATE exchanges SET status = 'completed' WHERE slug = :s", s=made["slug"])
        assert client.get(profile).json()["boxes_missed"] == 1

        admin_command(["forgive", me(members[0])["email"]])
        assert client.get(profile).json()["boxes_missed"] == 0
        assert join(members[0], nextone).status_code in (200, 201)

    def test_boxes_that_arrived_are_counted_once_it_is_over(self, client, people):
        members = people(3)
        made = matched(client, members)
        profile = f"users/{me(members[0])['username']}"
        for person in members:
            send(person, made)
        post(members[0], made, "received")
        post(members[1], made, "received")
        assert client.get(profile).json()["boxes_sent"] == 0
        post(members[2], made, "received")
        assert client.get(profile).json()["boxes_sent"] == 1

    def test_a_tracking_number_is_needed(self, client, people):
        members = people(3)
        made = matched(client, members)
        for body in ({"carrier": "dtdc"}, {"carrier": "dtdc", "tracking_number": "  "}):
            assert post(members[0], made, "my-assignment/sent", **body).status_code == 422


def test_an_unknown_box_is_not_found(client):
    assert client.get(f"boxes/{uuid4()}").status_code == 404
