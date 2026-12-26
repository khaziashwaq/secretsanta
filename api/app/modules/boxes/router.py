from datetime import timedelta
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query, Request, Response

from app.core.db import SessionDep, get_session_factory
from app.core.ratelimit import enforce
from app.core.request import client_ip
from app.modules.auth.dependencies import OptionalUser
from app.modules.boxes import service
from app.modules.boxes.schemas import Answer, BoxMap, GuessIn, WallBox, WallPage

router = APIRouter(prefix="/boxes", tags=["Boxes"])


@router.get("")
def wall(session: SessionDep, cursor: Annotated[str | None, Query(max_length=200)] = None) -> WallPage:
    return service.wall(session, cursor)


@router.get("/map")
def box_map(session: SessionDep) -> BoxMap:
    return service.box_map(session)


@router.get("/{box_id}")
def one(box_id: UUID, session: SessionDep) -> WallBox:
    return service.one(session, box_id)


@router.get("/{box_id}/photo", response_class=Response, responses={200: {"content": {"image/jpeg": {}}}})
def photo(box_id: UUID, user: OptionalUser, session: SessionDep) -> Response:
    data, public = service.photo(session, box_id, user)
    # An hour at most, so a photo taken off the wall soon disappears everywhere.
    cache = "public, max-age=3600" if public else "private, no-store"
    return Response(data, media_type="image/jpeg", headers={"Cache-Control": cache})


@router.post("/{box_id}/guess")
def guess(box_id: UUID, data: GuessIn, request: Request, session: SessionDep) -> Answer:
    session.commit()
    enforce(get_session_factory(), f"guess:{client_ip(request)}", 200, timedelta(hours=1))
    return service.guess(session, box_id, data.state_code)
