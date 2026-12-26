"""Things members do, shared by the tests that need an exchange to be further along."""

import base64
import io

from PIL import Image
from sqlalchemy import text

from app.core.db import get_engine
from tests.integration.test_exchanges import create, join, pass_time, tick

IDEAS = [{"title": f"Idea {n}", "note": f"note {n}"} for n in range(1, 4)]
ADDRESS = {
    "recipient_name": "Secret Name",
    "phone": "9876543210",
    "line1": "221 Hidden Lane",
    "city": "Shillong",
    "state_code": "ML",
    "pin_code": "793001",
}


def me(person):
    return person.get("users/me").json()


def picture(size=(900, 600), kind="JPEG", **options):
    out = io.BytesIO()
    Image.new("RGB", size, "#ddbf92").save(out, kind, **options)
    return base64.b64encode(out.getvalue()).decode()


BOX = {
    "photo": picture(),
    "city": "Shillong",
    "state_code": "ML",
    "clue": "It rains here.",
    "is_public": True,
}


def pack(person, made, **changes):
    return person.put(f"exchanges/{made['slug']}/box", json={**BOX, **changes})


def prepare(person, made, **address):
    assert pack(person, made).status_code == 200
    assert person.put("users/me/wishlist", json={"items": IDEAS}).status_code == 200
    assert person.post("users/me/addresses", json={**ADDRESS, **address}).status_code == 201


def rows(query, **values):
    with get_engine().begin() as connection:
        result = connection.execute(text(query), values)
        return [tuple(row) for row in result] if result.returns_rows else []


def gathered(members, *, ready=True, **changes):
    """An exchange everyone has joined and, unless told otherwise, prepared for."""
    made = create(members[0], **changes)
    for person in members[1:]:
        assert join(person, made).status_code in (200, 201)
    for person in members if ready else []:
        prepare(person, made)
    return made


def matched(client, members, **changes):
    made = gathered(members, **changes)
    pass_time(made, "matching_at")
    assert tick(client).status_code == 200
    return made


def active_pairs(made):
    """Who gives to whom, by username, straight from the database."""
    return dict(
        rows(
            "SELECT s.username, r.username FROM assignments a"
            " JOIN exchanges e ON e.id = a.exchange_id"
            " JOIN exchange_members sm ON sm.id = a.santa_id JOIN user_profiles s ON s.user_id = sm.user_id"
            " JOIN exchange_members rm ON rm.id = a.recipient_id"
            " JOIN user_profiles r ON r.user_id = rm.user_id"
            " WHERE e.slug = :slug AND a.status = 'active'",
            slug=made["slug"],
        )
    )


def assignment(person, made):
    return person.get(f"exchanges/{made['slug']}/my-assignment")
