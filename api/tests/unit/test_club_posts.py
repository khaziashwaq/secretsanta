from datetime import date, timedelta
from uuid import uuid4

import pytest

from app.modules.clubs.posts import plan

START = date(2027, 1, 1)


@pytest.mark.parametrize("length", [0, 1, 2, 3, 4, 5, 8, 9, 14, 28])
@pytest.mark.parametrize("count", [0, 1, 3, 6])
def test_posts_never_share_a_day(length, count):
    closes = START + timedelta(days=length)
    photos = [(uuid4(), f"Thing {n}") for n in range(count)]
    found = plan(
        club="Club", price="₹499", title="Box", description="", items=["Map"], photos=photos,
        starts=START, closes=closes, posts=closes + timedelta(days=2),
    )  # fmt: skip
    days = [post.day for post in found]
    assert days == sorted(set(days))
    assert found[0].kind == "reveal" and found[-1].kind == "posting"
    assert len({post.key for post in found}) == len(found)
    if length >= 14:
        assert sum(post.kind == "item" for post in found) == max(0, count - 1)
