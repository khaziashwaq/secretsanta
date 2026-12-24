from datetime import timedelta

from fastapi import APIRouter

from app.core.db import SessionDep, get_session_factory
from app.core.ratelimit import enforce
from app.modules.auth.dependencies import CurrentUser, VerifiedUser
from app.modules.trust import service
from app.modules.users.schemas import Person

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("/me/blocks")
def list_blocked(user: CurrentUser, session: SessionDep) -> list[Person]:
    return service.list_blocked(session, user.id)


@router.post("/{username}/block", status_code=204)
def block(username: str, user: VerifiedUser, session: SessionDep) -> None:
    """Never match these two people. The answer is the same whether or not they were already matched."""
    session.commit()
    enforce(get_session_factory(), f"block:{user.id}", 20, timedelta(days=1))
    service.block(session, user.id, username)


@router.delete("/{username}/block", status_code=204)
def unblock(username: str, user: CurrentUser, session: SessionDep) -> None:
    service.unblock(session, user.id, username)
