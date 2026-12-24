from collections.abc import Callable
from uuid import UUID

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.modules.users import service as users
from app.modules.wishlists.models import Wishlist, WishlistItem
from app.modules.wishlists.schemas import GiftIdeaOut, WishlistIn, WishlistOut

IDEAS_NEEDED = 3


def read(session: Session, user_id: UUID) -> WishlistOut:
    wishlist = session.get(Wishlist, user_id)
    items = session.scalars(
        select(WishlistItem).where(WishlistItem.user_id == user_id).order_by(WishlistItem.position)
    )
    return WishlistOut(
        items=[GiftIdeaOut.model_validate(item, from_attributes=True) for item in items],
        avoid=wishlist.avoid if wishlist else "",
        note=wishlist.note if wishlist else "",
    )


def save(
    session: Session, user_id: UUID, data: WishlistIn, in_use: Callable[[Session, UUID], bool]
) -> WishlistOut:
    """Replace the whole list. `in_use` says whether a Santa may already be shopping from it."""
    users.hold_account(session, user_id, alone=True)
    row = insert(Wishlist).values(user_id=user_id, avoid=data.avoid, note=data.note)
    session.execute(
        row.on_conflict_do_update(
            index_elements=[Wishlist.user_id],
            set_={"avoid": row.excluded.avoid, "note": row.excluded.note, "updated_at": func.now()},
        )
    )
    # Asked after taking the row's lock, which matching also takes, so the answer can't go out of date.
    if len(data.items) < IDEAS_NEEDED and in_use(session, user_id):
        message = f"Your Santa is using this list, so keep at least {IDEAS_NEEDED} ideas on it."
        raise AppError(409, "wishlist_in_use", message, {"items": message})
    session.execute(delete(WishlistItem).where(WishlistItem.user_id == user_id))
    session.add_all(
        WishlistItem(user_id=user_id, position=i, **item.model_dump())
        for i, item in enumerate(data.items, start=1)
    )
    session.commit()
    session.expire_all()
    return read(session, user_id)


def erase(session: Session, user_id: UUID) -> None:
    session.execute(delete(Wishlist).where(Wishlist.user_id == user_id))
