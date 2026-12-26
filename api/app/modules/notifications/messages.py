"""The words for each kind of news. The same ones appear on the site and in email."""

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Literal

from app.modules.exchanges.models import Exchange

Kind = Literal[
    "budget_decided", "cancelled", "reminder", "removed", "matched", "new_recipient",
    "send_reminder", "missed", "gift_sent", "gift_received", "gift_delayed", "backup", "nobody_left",
    "box_returned",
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
    "too_few_people": "There weren't enough people with a packed box and an address.",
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
                f"Time to pack: the budget is {budget}",
                [
                    f"{name} has voted for boxes worth about {budget}. Pack yours and add a photo by"
                    f" {_moment(exchange.matching_at)}. Only packed boxes are matched.",
                    "If that's more than you'd like to spend, you can leave freely until then.",
                ],
                "Pack your box",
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
                    f"People are matched on {_moment(exchange.matching_at)}, and you still need a photo of"
                    " your packed box or a delivery address.",
                    "Without both, you'll be taken out of the exchange when matching starts.",
                ],
                "Finish getting ready",
                page,
            )
        case "box_returned":
            return Message(
                "Please photograph your box again",
                [
                    f"We couldn't accept the photo for your box in {name}. It needs to show the things"
                    " you've packed, with no faces, names, addresses or phone numbers.",
                    f"Add a new one by {_moment(exchange.matching_at)} to be matched.",
                ],
                "Add a new photo",
                page,
            )
        case "removed":
            return Message(
                f"You weren't matched in {name}",
                [
                    "Your packed box or delivery address was missing when people were matched, so we took"
                    " you out of the exchange.",
                    "You don't need to send anything.",
                ],
                "Find another exchange",
                "/explore",
            )
        case "matched":
            return Message(
                "Your box has somewhere to go",
                [
                    f"{name} is matched. Open the label to see who your box is for.",
                    f"Post it by {_day(exchange.dispatch_deadline)}, then add the tracking number.",
                ],
                "Open the label",
                f"{page}/assignment",
            )
        case "new_recipient":
            return Message(
                "Your box is for someone new",
                [
                    f"The matches in {name} have changed, so your box now goes to a different person.",
                    "Open the label again before you post it.",
                ],
                "Open the label",
                f"{page}/assignment",
            )
        case "send_reminder":
            return Message(
                "Time to post your box",
                [
                    f"Someone in {name} is looking forward to it. Please post it soon, then add the"
                    " tracking number.",
                    "If it isn't sent in time, a volunteer will send one instead, and you won't be able to"
                    " join another exchange until you've put it right with us.",
                ],
                "Open the label",
                page,
            )
        case "missed":
            return Message(
                "We've asked someone else to send a box",
                [
                    f"We didn't hear that you'd posted your box in {name}, so a volunteer will step in.",
                    "You can't join another exchange for now. If you've already posted it, or something went"
                    " wrong, please write to us.",
                ],
                "See the exchange",
                page,
            )
        case "gift_sent":
            return Message(
                "A box is on its way to you",
                [f"Someone in {name} has posted your box.", "When it arrives, let them know."],
                "See the exchange",
                page,
            )
        case "gift_received":
            return Message(
                "Your box arrived",
                [f"The person you sent to in {name} has your box. Thank you for making someone's day."],
                "See if they left a note",
                page,
            )
        case "gift_delayed":
            return Message(
                "Your box will take a little longer",
                [
                    f"The first person sending to you in {name} couldn't do it. We're arranging another box"
                    " for you.",
                    "You don't need to do anything.",
                ],
                "See the exchange",
                page,
            )
        case "backup":
            return Message(
                "Could you be someone's backup sender?",
                [
                    f"You offered to help in {name}, and someone needs you: their box was never sent.",
                    "There's a second label waiting. Please pack another box and post it within 7 days.",
                ],
                "Open the second label",
                f"{page}/assignment?kind=backup",
            )
        case "nobody_left":
            return Message(
                "You don't need to send your box",
                [
                    f"The person you were matched with in {name} has left, and everyone else has a sender.",
                    "Thank you for being ready to give.",
                ],
                "See the exchange",
                page,
            )
