"""Whether someone has kept their side: gifts that arrived, and gifts that were never sent."""

from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modules.auth.models import User
from app.modules.exchanges.models import Exchange, Member
from app.modules.matching.models import Assignment
from app.modules.sending.models import Shipment
from app.modules.users import service as users
from app.modules.users.schemas import Profile, PublicProfile


def _missed(user_id: UUID) -> object:
    """Not volunteers who couldn't manage a second box, and not what an administrator has forgiven."""
    return (
        select(func.count())
        .select_from(Assignment)
        .join(Member, Member.id == Assignment.santa_id)
        .join(User, User.id == Member.user_id)
        .join(Exchange, Exchange.id == Assignment.exchange_id)
        .where(
            Member.user_id == user_id,
            Assignment.kind == "primary",
            Assignment.status == "defaulted",
            User.forgiven_at.is_(None) | (Assignment.ended_at > User.forgiven_at),
        )
    )


def owes_a_box(session: Session, user_id: UUID) -> bool:
    return bool(session.scalar(_missed(user_id)))  # type: ignore[call-overload]


def public_profile(session: Session, username: str) -> Profile:
    profile = users.find_profile(session, username)
    over = Exchange.status == "completed"
    sent = session.scalar(
        select(func.count())
        .select_from(Shipment)
        .join(Assignment, Assignment.id == Shipment.assignment_id)
        .join(Member, Member.id == Assignment.santa_id)
        .join(Exchange, Exchange.id == Assignment.exchange_id)
        .where(Member.user_id == profile.user_id, Shipment.received_at.is_not(None), over)
    )
    missed = session.scalar(_missed(profile.user_id).where(over))  # type: ignore[attr-defined]
    return Profile(
        **PublicProfile.model_validate(profile, from_attributes=True).model_dump(),
        boxes_sent=sent or 0,
        boxes_missed=missed or 0,
    )
