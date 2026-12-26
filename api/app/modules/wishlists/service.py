from uuid import UUID

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.modules.users import service as users
from app.modules.wishlists.models import Wishlist, WishlistItem
from app.modules.wishlists.schemas import GiftIdeaOut, WishlistIn, WishlistOut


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


def save(session: Session, user_id: UUID, data: WishlistIn) -> WishlistOut:
    """Replace the whole list."""
    users.hold_account(session, user_id, alone=True)
    row = insert(Wishlist).values(user_id=user_id, avoid=data.avoid, note=data.note)
    session.execute(
        row.on_conflict_do_update(
            index_elements=[Wishlist.user_id],
            set_={"avoid": row.excluded.avoid, "note": row.excluded.note, "updated_at": func.now()},
        )
    )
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
