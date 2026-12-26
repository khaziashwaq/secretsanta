"""Packed boxes, and the public wall where people guess where a box came from.

A box reaches the wall only when its packer said yes, an administrator has looked at it, and it has
arrived. Until then nothing here says where it is from, because that could point to the packer.
"""

import base64
import binascii
import random
from datetime import datetime
from typing import get_args
from uuid import UUID

from sqlalchemy import DateTime, Select, delete, func, select, tuple_, type_coerce, update
from sqlalchemy.orm import Session

from app.core.catalog import StateCode
from app.core.errors import AppError, not_found
from app.modules.auth.models import User
from app.modules.boxes.models import Box
from app.modules.boxes.schemas import Answer, BoxIn, BoxMap, BoxOut, StateCount, WallBox, WallPage
from app.modules.exchanges.models import Exchange, Member
from app.modules.matching.models import Assignment
from app.modules.sending.models import Shipment

STATES: tuple[StateCode, ...] = get_args(StateCode)
PAGE = 12


def of_member(session: Session, member_id: UUID) -> Box | None:
    return session.scalar(select(Box).where(Box.member_id == member_id))


def read(session: Session, member_id: UUID) -> BoxOut | None:
    row = session.execute(select(Box, Box.photo.is_not(None)).where(Box.member_id == member_id)).first()
    if row is None:
        return None
    box, has_photo = row
    return BoxOut(
        id=box.id, city=box.city, state_code=box.state_code, clue=box.clue, is_public=box.is_public,
        packed_at=box.packed_at, has_photo=has_photo,
    )  # fmt: skip


def pack(session: Session, member: Member, data: BoxIn, photo: bytes | None, now: datetime) -> None:
    """The caller holds the exchange's lock, has checked that matching hasn't happened, and commits."""
    box = of_member(session, member.id)
    if box is None:
        if photo is None:
            message = "Add a photo of your packed box."
            raise AppError(422, "invalid_input", message, {"photo": message})
        box = Box(member_id=member.id)
        session.add(box)
    if photo is not None:
        box.photo = photo
    box.city, box.state_code, box.clue = data.city, data.state_code, data.clue
    box.is_public, box.packed_at, box.review = data.is_public, now, "pending"


# ── The wall ──


def _arrived() -> Select[Box, datetime]:
    """Boxes that reached the person they were matched with."""
    return (  # received_at is filled in, by the condition below
        select(Box, type_coerce(Shipment.received_at, DateTime(timezone=True)))
        .join(Assignment, Assignment.santa_id == Box.member_id)
        .join(Shipment, Shipment.assignment_id == Assignment.id)
        .where(
            Assignment.kind == "primary",
            Assignment.status == "active",
            Shipment.received_at.is_not(None),
        )
    )


def _shown() -> Select[Box, datetime]:
    return _arrived().where(Box.is_public, Box.review == "approved", Box.photo.is_not(None))


def _choices(box: Box) -> list[StateCode]:
    """Four states, always the same four for a box, in alphabetical order so the order gives nothing away."""
    others = [code for code in STATES if code != box.state_code]
    picked = random.Random(box.id.int).sample(others, 3)  # noqa: S311 - a game, not a secret
    return sorted([*picked, box.state_code])  # type: ignore[list-item]


def _wall_box(box: Box, arrived_at: datetime) -> WallBox:
    return WallBox(
        id=box.id, clue=box.clue, arrived_at=arrived_at, choices=_choices(box), guesses=box.guesses
    )


def wall(session: Session, cursor: str | None, limit: int = PAGE) -> WallPage:
    query = _shown()
    place = tuple_(Shipment.received_at, Box.id)
    if cursor:
        try:
            moment, box_id = base64.urlsafe_b64decode(cursor).decode().split(" ")
            query = query.where(place < (datetime.fromisoformat(moment), UUID(box_id)))
        except (ValueError, binascii.Error) as exc:
            raise AppError(422, "invalid_input", "That page link isn't valid.") from exc
    rows = session.execute(query.order_by(Shipment.received_at.desc(), Box.id.desc()).limit(limit + 1)).all()
    more, rows = len(rows) > limit, rows[:limit]
    last = f"{rows[-1][1].isoformat()} {rows[-1][0].id}" if more else ""
    return WallPage(
        items=[_wall_box(box, arrived) for box, arrived in rows],
        next_cursor=base64.urlsafe_b64encode(last.encode()).decode() if more else None,
    )


def _find(session: Session, box_id: UUID) -> tuple[Box, datetime]:
    row = session.execute(_shown().where(Box.id == box_id)).first()
    if row is None:
        raise not_found("We couldn't find that box.")
    return row[0], row[1]


def one(session: Session, box_id: UUID) -> WallBox:
    return _wall_box(*_find(session, box_id))


def guess(session: Session, box_id: UUID, state: StateCode) -> Answer:
    box, _ = _find(session, box_id)
    correct = state == box.state_code
    # Counted in the database, so simultaneous guesses all count.
    guesses, right = session.execute(
        update(Box)
        .where(Box.id == box_id)
        .values(guesses=Box.guesses + 1, right_guesses=Box.right_guesses + int(correct))
        .returning(Box.guesses, Box.right_guesses)
        .execution_options(synchronize_session=False)
    ).one()
    answer = Answer.model_validate(
        {
            "correct": correct, "city": box.city, "state_code": box.state_code,
            "guesses": guesses, "right_guesses": right,
        }
    )  # fmt: skip
    session.commit()
    return answer


def photo(session: Session, box_id: UUID, user: User | None) -> tuple[bytes, bool]:
    """The photo, and whether anyone may see it. Others are for the packer and administrators."""
    public = session.scalar(_shown().where(Box.id == box_id).with_only_columns(Box.photo))
    if public is not None:
        return public, True
    private = None
    if user:
        query = select(Box.photo).join(Member, Member.id == Box.member_id).where(Box.id == box_id)
        if user.role != "admin":
            query = query.where(Member.user_id == user.id)
        private = session.scalar(query)
    if private is None:
        raise not_found("We couldn't find that photo.")
    return private, False


def box_map(session: Session) -> BoxMap:
    arrived = _arrived().with_only_columns(Box.state_code, func.count()).group_by(Box.state_code)
    states = [
        StateCount.model_validate({"state_code": code, "boxes": count})
        for code, count in session.execute(arrived.order_by(Box.state_code))
    ]
    return BoxMap(total=sum(s.boxes for s in states), states=states)


# ── Forgetting ──


def unpack(session: Session, member_id: UUID) -> None:
    """The membership is over, or an administrator has sent the box back."""
    session.execute(delete(Box).where(Box.member_id == member_id))


def settle(session: Session, exchange_id: UUID) -> None:
    """The exchange is over. Keep only photos that are, or may still be, on the wall."""
    session.flush()
    members = select(Member.id).where(Member.exchange_id == exchange_id)
    arrived = _arrived().with_only_columns(Box.id).scalar_subquery()
    session.execute(delete(Box).where(Box.member_id.in_(members), Box.id.not_in(arrived)))
    session.execute(
        update(Box)
        .where(Box.member_id.in_(members), ~Box.is_public | (Box.review == "declined"))
        .values(photo=None, clue="")
    )


def erase(session: Session, user_id: UUID) -> None:
    session.execute(delete(Box).where(Box.member_id.in_(select(Member.id).where(Member.user_id == user_id))))


def waiting_for_review(session: Session) -> list[tuple[Box, Exchange, UUID]]:
    rows = session.execute(
        select(Box, Exchange, Member.user_id)
        .join(Member, Member.id == Box.member_id)
        .join(Exchange, Exchange.id == Member.exchange_id)
        .where(Box.review == "pending", Box.photo.is_not(None), Exchange.status != "cancelled")
        .where(Member.status == "active")
        .order_by(Box.packed_at)
        .limit(50)
    )
    return [(box, exchange, user) for box, exchange, user in rows]
