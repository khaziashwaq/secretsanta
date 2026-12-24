"""India Post's published Speed Post Parcel tariff, used for estimates before anyone has a parcel.

Recheck before each season, together with web/lib/tariff.ts (a test keeps the two equal).
"""

from datetime import date
from typing import Literal

from pydantic import BaseModel

SOURCE_URL = "https://www.indiapost.gov.in/mailproducts/domesticservices/speedpostparceldomestic"
EFFECTIVE_FROM = date(2026, 8, 1)
# Paise for a parcel up to 500 g. Zones and local delivery cannot be worked out reliably from an address,
# so the range runs from "within a state" to "other states".
WITHIN_STATE = 7600
OTHER_STATES = 9000


class PostageEstimate(BaseModel):
    from_paise: int
    to_paise: int
    tax_paise: None  # GST is extra and the tariff does not state it. Unknown is not zero.
    price_kind: Literal["published_tariff"] = "published_tariff"
    max_weight_grams: Literal[500] = 500
    source_name: str = "India Post Speed Post"
    source_url: str = SOURCE_URL
    effective_from: date = EFFECTIVE_FROM


def estimate_postage(allowed_states: list[str] | None) -> PostageEstimate:
    """The recipient is unknown before matching, so assume anywhere the exchange allows."""
    one_state = allowed_states is not None and len(set(allowed_states)) == 1
    return PostageEstimate(
        from_paise=WITHIN_STATE, to_paise=WITHIN_STATE if one_state else OTHER_STATES, tax_paise=None
    )


class PostageBand(BaseModel):
    """What the counter charges for one parcel, before GST."""

    max_weight_grams: int
    from_paise: int
    to_paise: int


# Heavier parcels cost more than we have a published figure for, so we say so instead of guessing.
_BANDS = ((500, WITHIN_STATE, OTHER_STATES), (1000, 10100, 14300))


def postage_between(origin: str | None, destination: str | None) -> list[PostageBand]:
    if origin is None or destination is None:
        return [PostageBand(max_weight_grams=g, from_paise=a, to_paise=b) for g, a, b in _BANDS]
    prices = [(g, a if origin == destination else b) for g, a, b in _BANDS]
    return [PostageBand(max_weight_grams=g, from_paise=p, to_paise=p) for g, p in prices]
