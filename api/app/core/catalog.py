"""Fixed choices. The web client gets these as generated types, so both sides stay in step."""

import re
import unicodedata
from typing import Annotated, Literal

from pydantic import AfterValidator

AvatarKey = Literal["parcel", "kite", "chai", "marigold", "book", "lamp", "mango", "peacock"]
GiftCategory = Literal[
    "books", "stationery", "coffee_tea", "snacks", "plants", "handmade", "home_decor", "games_puzzles",
    "art_craft", "accessories", "self_care", "music", "kitchen", "tech_accessories",
]  # fmt: skip
Interest = Literal[
    "reading", "cooking", "travel", "cricket", "football", "fitness", "music", "films", "gaming", "gardening",
    "photography", "art", "writing", "history", "science", "pets", "yoga", "dance", "craft", "board_games",
]  # fmt: skip
Theme = Literal[
    "anything", "under_50", "childhood", "smells_good", "one_street", "snacks", "handmade", "festive"
]
CoverKey = Literal["parcels", "books", "coffee", "stationery", "strangers", "sweets", "plants", "handmade"]
# ISO 3166-2:IN
StateCode = Literal[
    "AN", "AP", "AR", "AS", "BR", "CH", "CG", "DH", "DL", "GA", "GJ", "HR", "HP", "JK", "JH", "KA", "KL", "LA",
    "LD", "MP", "MH", "MN", "ML", "MZ", "NL", "OD", "PY", "PB", "RJ", "SK", "TN", "TS", "TR", "UP", "UK", "WB",
]  # fmt: skip

_JOINERS = "\u200c\u200d"  # needed to spell correctly in several Indian scripts


def clean_text(value: str) -> str:
    """Normalise, drop invisible and control characters, and collapse whitespace."""
    value = unicodedata.normalize("NFC", value)
    kept = [c if not c.isspace() else " " for c in value]
    visible = [c for c in kept if c in _JOINERS or unicodedata.category(c)[0] != "C"]
    return re.sub(r" +", " ", "".join(visible)).strip()


def _readable(value: str) -> str:
    value = clean_text(value)
    if not any(unicodedata.category(c)[0] in "LN" for c in value):
        raise ValueError("Use at least one letter or number.")
    return value


def _length(low: int, high: int) -> AfterValidator:
    def check(value: str) -> str:
        if not low <= len(value) <= high:
            raise ValueError(f"Use {low} to {high} characters.")
        return value

    return AfterValidator(check)


def _pin(value: str) -> str:
    value = re.sub(r"\s", "", value)
    if not re.fullmatch(r"[1-9][0-9]{5}", value):
        raise ValueError("Enter a 6-digit PIN code.")
    return value


def _phone(value: str) -> str:
    digits = re.sub(r"[\s\-().]", "", value)
    digits = re.sub(r"^(\+91|0091|91(?=[0-9]{10}$)|0)", "", digits)
    if not re.fullmatch(r"[6-9][0-9]{9}", digits):
        raise ValueError("Enter a 10-digit Indian mobile number.")
    return digits


DisplayName = Annotated[str, AfterValidator(_readable), _length(1, 40)]
PersonName = Annotated[str, AfterValidator(_readable), _length(2, 80)]
City = Annotated[str, AfterValidator(_readable), _length(2, 60)]
AddressLine = Annotated[str, AfterValidator(_readable), _length(3, 120)]
OptionalLine = Annotated[str, AfterValidator(clean_text), _length(0, 120)]
PinCode = Annotated[str, AfterValidator(_pin)]
IndianMobile = Annotated[str, AfterValidator(_phone)]
ExchangeName = Annotated[str, AfterValidator(_readable), _length(3, 80)]
GiftIdea = Annotated[str, AfterValidator(_readable), _length(2, 120)]
ShortNote = Annotated[str, AfterValidator(clean_text), _length(0, 200)]
LongNote = Annotated[str, AfterValidator(clean_text), _length(0, 500)]
Description = Annotated[str, AfterValidator(clean_text), _length(0, 600)]
