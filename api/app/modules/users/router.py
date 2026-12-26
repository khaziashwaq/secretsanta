from datetime import timedelta
from uuid import UUID

from fastapi import APIRouter, Response

from app.core.db import SessionDep, get_session_factory
from app.core.ratelimit import enforce
from app.modules.auth import service as auth
from app.modules.auth.dependencies import CurrentUser
from app.modules.auth.router import COOKIE, COOKIE_PATH
from app.modules.sending import record
from app.modules.users import service
from app.modules.users.schemas import AddressIn, AddressOut, DeleteAccountIn, Me, Profile, ProfileUpdate

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("/me")
def read_me(user: CurrentUser, session: SessionDep) -> Me:
    return service.get_me(session, user)


@router.patch("/me")
def update_me(data: ProfileUpdate, user: CurrentUser, session: SessionDep) -> Me:
    return service.update_me(session, user, data)


@router.post("/me/delete", status_code=204)
def delete_me(data: DeleteAccountIn, response: Response, user: CurrentUser, session: SessionDep) -> None:
    session.commit()  # hand back this request's connection while the counter uses its own
    enforce(get_session_factory(), f"delete:{user.id}", 10, timedelta(minutes=15))
    auth.delete_account(session, user.id, data.password)
    response.delete_cookie(COOKIE, path=COOKIE_PATH)


@router.get("/me/addresses")
def list_addresses(user: CurrentUser, session: SessionDep) -> list[AddressOut]:
    return service.list_addresses(session, user.id)


@router.post("/me/addresses", status_code=201)
def add_address(data: AddressIn, user: CurrentUser, session: SessionDep) -> AddressOut:
    return service.add_address(session, user.id, data)


@router.put("/me/addresses/{address_id}")
def replace_address(address_id: UUID, data: AddressIn, user: CurrentUser, session: SessionDep) -> AddressOut:
    return service.replace_address(session, user.id, address_id, data)


@router.delete("/me/addresses/{address_id}", status_code=204)
def delete_address(address_id: UUID, user: CurrentUser, session: SessionDep) -> None:
    service.delete_address(session, user.id, address_id)


@router.get("/{username}")
def read_profile(username: str, session: SessionDep) -> Profile:
    return record.public_profile(session, username)
