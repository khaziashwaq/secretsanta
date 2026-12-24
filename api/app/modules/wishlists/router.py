from fastapi import APIRouter

from app.core.db import SessionDep
from app.modules.auth.dependencies import CurrentUser
from app.modules.matching import service as matching
from app.modules.wishlists import service
from app.modules.wishlists.schemas import WishlistIn, WishlistOut

router = APIRouter(prefix="/users/me/wishlist", tags=["Wishlist"])


@router.get("")
def read(user: CurrentUser, session: SessionDep) -> WishlistOut:
    """Only the owner sees this here. Their Santa sees it as part of an assignment."""
    return service.read(session, user.id)


@router.put("")
def save(data: WishlistIn, user: CurrentUser, session: SessionDep) -> WishlistOut:
    return service.save(session, user.id, data, matching.has_santa)
