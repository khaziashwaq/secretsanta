"""Plans a month of posts for one box. Pure functions, so the page and the reminder emails always agree."""

from datetime import date, timedelta
from uuid import UUID

from app.modules.clubs.schemas import PlannedPost

Photo = tuple[UUID, str]


def _day(value: date) -> str:
    return f"{value.day} {value:%B}"


def plan(
    *, club: str, price: str, title: str, description: str, items: list[str], photos: list[Photo],
    starts: date, closes: date, posts: date,
) -> list[PlannedPost]:  # fmt: skip
    """The first photo shows the whole box. Each later one is a close-up that gets a day of its own."""
    cover = photos[0][0] if photos else None
    link = "Link in bio."
    inside = "\n".join(f"• {item}" for item in items)
    found = [
        PlannedPost(
            key="reveal", kind="reveal", day=starts, title="Show the whole box", photo_id=cover,
            caption="\n\n".join(filter(None, [
                f"This month from {club}: {title}.", description, inside and f"Inside:\n{inside}",
                f"{price}. Orders close on {_day(closes)}. {link}",
            ])),
        )
    ]  # fmt: skip
    # Close-ups go between the reveal and the "closing soon" post, never two on one day.
    closeups = photos[1:]
    first, last = starts + timedelta(days=1), closes - timedelta(days=4)
    room = (last - first).days + 1
    shown = closeups[: max(0, room)]
    for index, (photo_id, caption) in enumerate(shown):
        day = first + timedelta(days=(index * room + room // 2) // len(shown))
        name = caption or f"Close-up {index + 1}"
        found.append(
            PlannedPost(
                key=f"item-{photo_id}", kind="item", day=day, title=name, photo_id=photo_id,
                caption=f"A closer look at {title}: {caption or 'one of the things inside'}.\n\n"
                f"Orders close on {_day(closes)}. {link}",
            )
        )  # fmt: skip
    soon = closes - timedelta(days=3)
    if soon > starts:
        found.append(
            PlannedPost(
                key="closing_soon", kind="closing_soon", day=soon, title="Three days left", photo_id=cover,
                caption=f"Three days left to get {title}.\n\nOrders close on {_day(closes)}, "
                f"and everything is posted from {_day(posts)}. {link}",
            )
        )  # fmt: skip
    if closes > starts:
        found.append(
            PlannedPost(
                key="last_day", kind="last_day", day=closes, title="Last day to order", photo_id=cover,
                caption=f"Last day for {title}. Orders close tonight.\n\n{price}. {link}",
            )
        )  # fmt: skip
    found.append(
        PlannedPost(
            key="posting", kind="posting", day=posts, title="On its way", photo_id=cover,
            caption=f"{title} is on its way to your letterbox.\n\n"
            "When yours arrives, tag us. We love seeing where it ends up.",
        )
    )  # fmt: skip
    return found


def shots(items: list[str]) -> list[str]:
    """Short clips to film while packing anyway, about ten seconds each."""
    return [
        "Everything laid out on a table, from above",
        "Your hands putting things into one envelope",
        *[f"Close-up: {item}" for item in items[:3]],
        "The finished pile of envelopes, addresses hidden",
        "Dropping them at the post office",
    ]
