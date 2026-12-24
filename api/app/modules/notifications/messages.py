"""The words for each kind of news. The same ones appear on the site and in email."""

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Literal

from app.modules.exchanges.models import Exchange

Kind = Literal[
    "budget_decided", "cancelled", "reminder", "removed", "matched", "new_recipient",
    "send_reminder", "missed", "gift_sent", "gift_received", "gift_delayed", "backup", "nobody_left",
]  # fmt: skip

INDIA = timezone(timedelta(hours=5, minutes=30))


@dataclass(frozen=True)
class Message:
    title: str
    lines: list[str]
    button: str
    path: str


def _day(moment: datetime) -> str:
    local = moment.astimezone(INDIA)
    return f"{local.day} {local:%B}"


def _moment(moment: datetime) -> str:
    local = moment.astimezone(INDIA)
    return f"{_day(moment)} at {local.hour % 12 or 12}:{local:%M} {'am' if local.hour < 12 else 'pm'}"


def _rupees(paise: int | None) -> str:
    return f"₹{(paise or 0) // 100:,}"


_CANCELLED = {
    "too_few_people": "There weren't enough people left to exchange gifts.",
    "creator": "The person who created it has cancelled it.",
    "admin": "We've cancelled it because it broke our rules or put people at risk.",
    "no_match": "We couldn't find a way to match everyone.",
}


def render(kind: Kind, exchange: Exchange) -> Message:
    name, page = exchange.name, f"/exchanges/{exchange.slug}"
    budget = _rupees(exchange.winning_amount_paise)
    match kind:
        case "budget_decided":
            return Message(
                f"The budget is {budget}",
                [
                    f"{name} has voted for gifts of about {budget}. People are matched on"
                    f" {_moment(exchange.matching_at)}.",
                    "If that's more than you'd like to spend, you can leave freely until then.",
                ],
                "See the exchange",
                page,
            )
        case "cancelled":
            why = _CANCELLED[exchange.cancel_reason or "creator"]
            return Message(
                f"{name} is cancelled",
                [why, "You don't need to send anything."],
                "Find another exchange",
                "/explore",
            )
        case "reminder":
            return Message(
                f"Get ready for {name}",
                [
                    f"People are matched on {_moment(exchange.matching_at)}, and you still need a wishlist"
                    " with three ideas or a delivery address.",
                    "Without both, you'll be taken out of the exchange when matching starts.",
                ],
                "Finish getting ready",
                page,
            )
        case "removed":
            return Message(
                f"You weren't matched in {name}",
                [
                    "Your wishlist or delivery address was missing when people were matched, so we took you"
                    " out of the exchange.",
                    "You don't need to send anything.",
                ],
                "Find another exchange",
                "/explore",
            )
        case "matched":
            return Message(
                "Your parcel is ready to open",
                [
                    f"{name} is matched. Open your parcel to see who you're choosing a gift for.",
                    f"The budget is {budget}, and gifts are sent by {_day(exchange.dispatch_deadline)}.",
                ],
                "Open your parcel",
                f"{page}/assignment",
            )
        case "new_recipient":
            return Message(
                "You're choosing for someone new",
                [
                    f"The matches in {name} have changed, so your gift is now for a different person.",
                    "Open your parcel again to see their wishlist.",
                ],
                "Open your parcel",
                f"{page}/assignment",
            )
        case "send_reminder":
            return Message(
                "Time to send your gift",
                [
                    f"Someone in {name} is looking forward to your parcel. Please post it soon, then tell"
                    " us.",
                    "If it isn't sent in time, a volunteer will send one instead.",
                ],
                "Open your parcel",
                page,
            )
        case "missed":
            return Message(
                "We've passed your gift to someone else",
                [
                    f"We didn't hear that you'd sent your gift in {name}, so a volunteer will step in.",
                    "If you've already posted it, please write to us.",
                ],
                "See the exchange",
                page,
            )
        case "gift_sent":
            return Message(
                "A gift is on its way to you",
                [f"Your Santa in {name} has posted your gift.", "When it arrives, let them know."],
                "See the exchange",
                page,
            )
        case "gift_received":
            return Message(
                "Your gift arrived",
                [f"The person you sent to in {name} has their gift. Thank you for making someone's day."],
                "See if they left a note",
                page,
            )
        case "gift_delayed":
            return Message(
                "Your gift will take a little longer",
                [
                    f"Your first Santa in {name} couldn't send a gift. We're arranging another one for you.",
                    "You don't need to do anything.",
                ],
                "See the exchange",
                page,
            )
        case "backup":
            return Message(
                "Could you be someone's backup Santa?",
                [
                    f"You offered to help in {name}, and someone needs you: their Santa didn't come through.",
                    "There's a second parcel waiting. Please send it within 7 days.",
                ],
                "Open the second parcel",
                f"{page}/assignment?kind=backup",
            )
        case "nobody_left":
            return Message(
                "You don't need to send a gift",
                [
                    f"The person you were matched with in {name} has left, and everyone else has a Santa.",
                    "Thank you for being ready to give.",
                ],
                "See the exchange",
                page,
            )
