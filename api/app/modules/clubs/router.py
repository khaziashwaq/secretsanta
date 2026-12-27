from datetime import timedelta
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, Header, Request, Response

from app.core.db import SessionDep, get_session_factory
from app.core.ratelimit import enforce
from app.core.request import client_ip
from app.modules.auth.dependencies import VerifiedUser
from app.modules.clubs import mail, service
from app.modules.clubs.schemas import (
    ClubAddress,
    ClubBoxIn,
    ClubIn,
    ClubMemberOut,
    ClubPhotoIn,
    ContentKit,
    JoinIn,
    JoinOut,
    LinkIn,
    LostIn,
    Membership,
    MyBox,
    MyClub,
    ParcelsIn,
    Posting,
    PublicClub,
    StatusIn,
    TrackingIn,
)
from app.modules.notifications.email import EmailSender, get_email_sender

router = APIRouter(prefix="/clubs/{slug}", tags=["Mail clubs"])
owner_router = APIRouter(prefix="/my-club", tags=["My mail club"])

HOUR = timedelta(hours=1)
Sender = Annotated[EmailSender, Depends(get_email_sender)]
# A header rather than part of the address, so the key never reaches a log.
MemberKey = Annotated[str, Header(alias="X-Member-Key", max_length=100)]


def _limit(bucket: str, limit: int) -> None:
    enforce(get_session_factory(), bucket, limit, HOUR)


def _limit_email(request: Request, slug: str, email: str) -> None:
    _limit(f"club-mail-ip:{client_ip(request)}", 40)
    _limit(f"club-mail-to:{email}", 5)
    _limit(f"club-mail-for:{slug.lower()}", 300)


def _send_posted(sender: EmailSender) -> None:
    with get_session_factory()() as session:
        service.send_posted(session, sender)


# ── Anyone ──


@router.get("")
def show(slug: str, session: SessionDep) -> PublicClub:
    return service.show(session, slug)


@router.get("/photos/{photo_id}", response_class=Response, responses={200: {"content": {"image/jpeg": {}}}})
def photo(slug: str, photo_id: UUID, session: SessionDep) -> Response:
    data = service.photo(session, slug, photo_id)
    return Response(data, media_type="image/jpeg", headers={"Cache-Control": "public, max-age=3600"})


@router.post("/join", status_code=201)
def join(
    slug: str, data: JoinIn, request: Request, tasks: BackgroundTasks, session: SessionDep, sender: Sender
) -> JoinOut:
    """Answers the same whether or not this email is already a member."""
    _limit_email(request, slug, data.email)
    club, member, is_new = service.join(session, slug, data)
    tasks.add_task(mail.private_link, sender, club, member.email, member.id, joined=is_new)
    return JoinOut(payment_url=club.payment_url)


@router.post("/link", status_code=202)
def send_link(
    slug: str, data: LinkIn, request: Request, tasks: BackgroundTasks, session: SessionDep, sender: Sender
) -> None:
    _limit_email(request, slug, data.email)
    club, member = service.find_member(session, slug, data.email)
    if member:
        tasks.add_task(mail.private_link, sender, club, member.email, member.id, joined=False)


# ── A member, with the private link from their email ──


@router.get("/member")
def membership(slug: str, key: MemberKey, session: SessionDep, response: Response) -> Membership:
    response.headers["Cache-Control"] = "no-store"
    return service.membership(session, slug, key)


@router.put("/member/address")
def change_address(slug: str, key: MemberKey, data: ClubAddress, session: SessionDep) -> Membership:
    return service.change_address(session, slug, key, data)


@router.put("/member/status")
def change_status(
    slug: str, key: MemberKey, data: StatusIn, session: SessionDep, sender: Sender
) -> Membership:
    _limit(f"club-member:{key[:32]}", 20)
    return service.change_status(session, sender, slug, key, data.status)


@router.post("/member/lost/{box_id}")
def report_lost(
    slug: str, box_id: UUID, key: MemberKey, data: LostIn, session: SessionDep, sender: Sender
) -> Membership:
    return service.report_lost(session, sender, slug, key, box_id, data.note)


# ── The owner ──


@owner_router.get("")
def my_club(user: VerifiedUser, session: SessionDep) -> MyClub | None:
    return service.my_club(session, user.id)


@owner_router.post("", status_code=201)
def create_club(data: ClubIn, user: VerifiedUser, session: SessionDep) -> MyClub:
    return service.create_club(session, user.id, data)


@owner_router.put("")
def update_club(data: ClubIn, user: VerifiedUser, session: SessionDep) -> MyClub:
    return service.update_club(session, user.id, data)


@owner_router.get("/members")
def members(user: VerifiedUser, session: SessionDep, response: Response) -> list[ClubMemberOut]:
    response.headers["Cache-Control"] = "no-store"
    return service.members(session, user.id)


@owner_router.delete("/members/{member_id}", status_code=204)
def remove_member(member_id: UUID, user: VerifiedUser, session: SessionDep) -> None:
    service.remove_member(session, user.id, member_id)


@owner_router.get("/boxes")
def my_boxes(user: VerifiedUser, session: SessionDep) -> list[MyBox]:
    return service.my_boxes(session, user.id)


@owner_router.post("/boxes", status_code=201)
def add_box(data: ClubBoxIn, user: VerifiedUser, session: SessionDep) -> MyBox:
    return service.add_box(session, user.id, data)


@owner_router.get("/boxes/{box_id}")
def my_box(box_id: UUID, user: VerifiedUser, session: SessionDep) -> MyBox:
    return service.my_box(session, user.id, box_id)


@owner_router.put("/boxes/{box_id}")
def update_box(box_id: UUID, data: ClubBoxIn, user: VerifiedUser, session: SessionDep) -> MyBox:
    return service.update_box(session, user.id, box_id, data)


@owner_router.delete("/boxes/{box_id}", status_code=204)
def delete_box(box_id: UUID, user: VerifiedUser, session: SessionDep) -> None:
    service.delete_box(session, user.id, box_id)


@owner_router.post("/boxes/{box_id}/photos", status_code=201)
def add_photo(box_id: UUID, data: ClubPhotoIn, user: VerifiedUser, session: SessionDep) -> MyBox:
    _limit(f"club-photo:{user.id}", 60)
    return service.add_photo(session, user.id, box_id, data)


@owner_router.get(
    "/photos/{photo_id}", response_class=Response, responses={200: {"content": {"image/jpeg": {}}}}
)
def my_photo(photo_id: UUID, user: VerifiedUser, session: SessionDep) -> Response:
    data = service.my_photo(session, user.id, photo_id)
    return Response(data, media_type="image/jpeg", headers={"Cache-Control": "private, no-store"})


@owner_router.delete("/photos/{photo_id}", status_code=204)
def delete_photo(photo_id: UUID, user: VerifiedUser, session: SessionDep) -> None:
    service.delete_photo(session, user.id, photo_id)


@owner_router.get("/boxes/{box_id}/posting")
def posting(box_id: UUID, user: VerifiedUser, session: SessionDep, response: Response) -> Posting:
    response.headers["Cache-Control"] = "no-store"
    return service.posting(session, user.id, box_id)


@owner_router.put("/boxes/{box_id}/parcels")
def change_parcels(
    box_id: UUID,
    data: ParcelsIn,
    user: VerifiedUser,
    tasks: BackgroundTasks,
    session: SessionDep,
    sender: Sender,
    response: Response,
) -> Posting:
    response.headers["Cache-Control"] = "no-store"
    result = service.change_parcels(session, user.id, box_id, data)
    if data.action == "posted":
        tasks.add_task(_send_posted, sender)
    return result


@owner_router.put("/boxes/{box_id}/parcels/{member_id}/tracking")
def set_tracking(
    box_id: UUID,
    member_id: UUID,
    data: TrackingIn,
    user: VerifiedUser,
    session: SessionDep,
    response: Response,
) -> Posting:
    response.headers["Cache-Control"] = "no-store"
    return service.set_tracking(session, user.id, box_id, member_id, data.tracking)


@owner_router.get("/boxes/{box_id}/content")
def content_kit(box_id: UUID, user: VerifiedUser, session: SessionDep) -> ContentKit:
    return service.content_kit(session, user.id, box_id)
