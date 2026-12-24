from datetime import datetime
from typing import Literal

from pydantic import BaseModel

from app.core.catalog import GiftCategory, StateCode
from app.modules.sending.schemas import ShipmentOut
from app.modules.shipping.tariff import PostageBand
from app.modules.users.schemas import PublicProfile
from app.modules.wishlists.schemas import WishlistOut

AssignmentKind = Literal["primary", "backup"]
Need = Literal["wishlist", "address"]


class Destination(BaseModel):
    city: str
    state_code: StateCode


class OwnDestination(Destination):
    pin_code: str


class Recipient(PublicProfile):
    """What a Santa learns about their recipient before sending."""

    liked_categories: list[GiftCategory]
    disliked_categories: list[GiftCategory]


class AssignmentOut(BaseModel):
    """Only ever returned to the Santa. Nothing here or anywhere else tells a recipient who that is."""

    opened: bool
    recipient: Recipient
    destination: Destination | None  # null once the exchange is over and addresses are erased
    send_by: datetime
    shipment: ShipmentOut | None
    postage: list[PostageBand]  # India Post's published prices for this route, before GST
    wishlist: WishlistOut
