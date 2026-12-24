from fastapi import APIRouter

from app.core.db import SessionDep
from app.modules.auth.dependencies import CurrentUser
from app.modules.notifications import service
from app.modules.notifications.schemas import NotificationOut, SeenIn

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("")
def recent(user: CurrentUser, session: SessionDep) -> list[NotificationOut]:
    return service.recent(session, user.id)


@router.post("/read", status_code=204)
def mark_read(data: SeenIn, user: CurrentUser, session: SessionDep) -> None:
    service.mark_read(session, user.id, data.until)
