import logging
from uuid import UUID

from app.core.config import get_settings
from app.modules.clubs.links import member_url
from app.modules.clubs.models import Club
from app.modules.notifications.email import EmailSender, compose

log = logging.getLogger("app.email")
PRODUCT = "Postday"


def deliver(
    sender: EmailSender, kind: str, to: str, subject: str, lines: list[str], button: str, url: str,
    *, brand: str = PRODUCT, key: str | None = None,
) -> bool:  # fmt: skip
    text, body = compose(lines, button, url, brand=brand)
    try:
        sender.send(to, subject, text, body, key=key)
        log.info("email sent", extra={"kind": kind})
        return True
    except Exception as exc:
        log.error("email failed", extra={"kind": kind, "error": type(exc).__name__})
        return False


def private_link(sender: EmailSender, club: Club, to: str, member_id: UUID, *, joined: bool) -> None:
    """The same button either way, so an email never depends on what the page showed."""
    lines = (
        [
            f"Thanks for joining {club.name}. You're on the list once your payment reaches them.",
            "Keep this email. Its button lets you change your address, pause, cancel or see what's posted.",
        ]
        if joined
        else [
            f"Here's your private link for {club.name}. You're already on their list. Nothing has changed.",
            "It lets you change your address, pause, cancel or see what's been posted.",
        ]
    )
    subject = f"You've joined {club.name}" if joined else f"Your link for {club.name}"
    deliver(
        sender, "club_link", to, subject,
        [*lines, "Don't forward it: anyone with it can change your membership."],
        "Open your membership", member_url(club.slug, member_id), brand=club.name,
    )  # fmt: skip


def posted(
    sender: EmailSender, club: Club, to: str, member_id: UUID, title: str, tracking: str, key: str
) -> bool:
    lines = [f"{title} from {club.name} is in the post."]
    if tracking:
        lines.append(f"Tracking number: {tracking}.")
    lines.append(
        f"Post can be slow. If it hasn't come after {club.wait_days} days, tell them with the button below."
    )
    return deliver(
        sender, "club_posted", to, f"{title} is on its way", lines,
        "Open your membership", member_url(club.slug, member_id), brand=club.name, key=key,
    )  # fmt: skip


def owner_news(sender: EmailSender, to: str, subject: str, lines: list[str], path: str) -> bool:
    return deliver(
        sender, "club_owner", to, subject, lines, "Open your club", get_settings().web_origin + path
    )
