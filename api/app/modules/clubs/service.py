import logging
import time
from collections.abc import Iterable
from datetime import date, datetime, timedelta
from typing import Any, Literal
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

from sqlalchemy import delete, func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.crypto import Sealed, get_address_cipher
from app.core.errors import AppError, not_found
from app.modules.auth.models import User
from app.modules.boxes import photos as photo_tools
from app.modules.clubs import mail, posts
from app.modules.clubs.links import read_member_key
from app.modules.clubs.models import Club, ClubBox, ClubMember, ClubParcel, ClubPhoto
from app.modules.clubs.schemas import (
    ClubAddress,
    ClubBoxIn,
    ClubIn,
    ClubMemberOut,
    ClubPhotoIn,
    ContentKit,
    JoinIn,
    MemberParcel,
    Membership,
    MemberStatus,
    MyBox,
    MyClub,
    ParcelsIn,
    PhotoOut,
    PlannedPost,
    Posting,
    PostingRow,
    PublicBox,
    PublicClub,
)
from app.modules.notifications.email import EmailSender
from app.modules.users.service import hold_account

log = logging.getLogger("app.clubs")
INDIA = ZoneInfo("Asia/Kolkata")
MAX_MEMBERS, MAX_BOXES, MAX_PHOTOS = 1000, 120, 6
FREE_MEMBERS = 10  # active ones; the web app's copy is in config/brand.ts
KEEP_ADDRESS_DAYS = 60
MAX_EMAIL_ATTEMPTS = 24  # the scheduler runs hourly, so about a day
REMIND_FROM_HOUR = 9


def now(session: Session) -> datetime:
    return session.execute(select(func.now())).scalar_one().astimezone(INDIA)


def _invalid(field: str, message: str) -> AppError:
    return AppError(422, "invalid_input", message, {field: message})


# ── Finding things ──


def _mine(session: Session, owner: UUID, *, lock: bool = False) -> Club:
    query = select(Club).where(Club.owner_id == owner)
    club = session.scalar(query.with_for_update() if lock else query)
    if club is None:
        raise not_found("You don't have a club yet.")
    return club


def _shown(session: Session, slug: str) -> Club:
    club = session.scalar(
        select(Club)
        .join(User, User.id == Club.owner_id)
        .where(Club.slug == slug.lower(), Club.hidden_at.is_(None), User.status == "active")
    )
    if club is None:
        raise not_found("We couldn't find that club.")
    return club


def _my_box(session: Session, club: Club, box_id: UUID, *, lock: bool = False) -> ClubBox:
    query = select(ClubBox).where(ClubBox.id == box_id, ClubBox.club_id == club.id)
    box = session.scalar(query.with_for_update() if lock else query)
    if box is None:
        raise not_found("We couldn't find that box.")
    return box


def _boxes(session: Session, club: Club) -> list[ClubBox]:
    return list(
        session.scalars(
            select(ClubBox)
            .where(ClubBox.club_id == club.id)
            .order_by(ClubBox.closes_on, ClubBox.created_at, ClubBox.id)
        )
    )


State = Literal["upcoming", "current", "past"]


def _states(boxes: list[ClubBox], today: date) -> dict[UUID, State]:
    """The open box that closes first is the current one. This is what keeps a page from going stale."""
    states: dict[UUID, State] = {}
    found = False
    for box in boxes:
        if box.closes_on < today:
            states[box.id] = "past"
        else:
            states[box.id] = "upcoming" if found else "current"
            found = True
    return states


def _photos(session: Session, box_ids: Iterable[UUID]) -> dict[UUID, list[PhotoOut]]:
    found: dict[UUID, list[PhotoOut]] = {}
    rows = session.execute(
        select(ClubPhoto.box_id, ClubPhoto.id, ClubPhoto.caption)
        .where(ClubPhoto.box_id.in_(list(box_ids)))
        .order_by(ClubPhoto.created_at, ClubPhoto.id)
    )
    for box_id, photo_id, caption in rows:
        found.setdefault(box_id, []).append(PhotoOut(id=photo_id, caption=caption))
    return found


def _box_fields(box: ClubBox, photos: dict[UUID, list[PhotoOut]]) -> dict[str, Any]:
    return {
        "id": box.id,
        "title": box.title,
        "description": box.description,
        "items": box.items,
        "closes_on": box.closes_on,
        "posts_on": box.posts_on,
        "photos": photos.get(box.id, []),
    }


# ── What anyone may see ──


def public_club(session: Session, club: Club) -> PublicClub:
    boxes = _boxes(session, club)
    states = _states(boxes, now(session).date())
    visible = [box for box in boxes if states[box.id] != "upcoming"]
    photos = _photos(session, [box.id for box in visible])
    shown = {box.id: PublicBox(**_box_fields(box, photos)) for box in visible}
    fields = {
        name: getattr(club, name) for name in PublicClub.model_fields if name not in ("current", "past")
    }
    return PublicClub(
        **fields,
        current=next((shown[box.id] for box in visible if states[box.id] == "current"), None),
        past=[shown[box.id] for box in reversed(visible) if states[box.id] == "past"][:24],
    )


def show(session: Session, slug: str) -> PublicClub:
    return public_club(session, _shown(session, slug))


def photo(session: Session, slug: str, photo_id: UUID) -> bytes:
    club = _shown(session, slug)
    states = _states(_boxes(session, club), now(session).date())
    row = session.execute(
        select(ClubPhoto.box_id, ClubPhoto.data).where(ClubPhoto.id == photo_id)
    ).one_or_none()
    if row is None or states.get(row.box_id, "upcoming") == "upcoming":
        raise not_found()
    data: bytes = row.data
    return data


# ── The owner's club ──


def _my_club(session: Session, club: Club) -> MyClub:
    active = session.scalar(
        select(func.count()).where(ClubMember.club_id == club.id, ClubMember.status == "active")
    )
    fields = {name: getattr(club, name) for name in ClubIn.model_fields}
    link = get_settings().plan_payment_url
    needs_plan = bool(link) and club.plan == "free" and (active or 0) > FREE_MEMBERS
    return MyClub(
        **fields,
        is_hidden=club.hidden_at is not None,
        active_members=active or 0,
        needs_plan=needs_plan,
        plan_payment_url=link if needs_plan else None,
    )


def my_club(session: Session, owner: UUID) -> MyClub | None:
    club = session.scalar(select(Club).where(Club.owner_id == owner))
    return _my_club(session, club) if club else None


def _save_club(session: Session) -> None:
    try:
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        if "uq_clubs_slug" in str(exc.orig):
            raise _invalid("slug", "Another club has that link. Try a different one.") from exc
        raise AppError(409, "already_exists", "You already have a club.") from exc


def create_club(session: Session, owner: UUID, data: ClubIn) -> MyClub:
    hold_account(session, owner)
    club = Club(owner_id=owner, **data.model_dump())
    session.add(club)
    _save_club(session)
    return _my_club(session, club)


def update_club(session: Session, owner: UUID, data: ClubIn) -> MyClub:
    club = _mine(session, owner, lock=True)
    if data.slug != club.slug and session.scalar(select(func.count()).where(ClubMember.club_id == club.id)):
        raise _invalid("slug", "Members already have this link in their emails, so it can't change.")
    for name, value in data.model_dump().items():
        setattr(club, name, value)
    _save_club(session)
    return _my_club(session, club)


def erase(session: Session, owner: UUID) -> None:
    session.execute(delete(Club).where(Club.owner_id == owner))


# ── Boxes ──


def _my_boxes(session: Session, club: Club, boxes: list[ClubBox] | None = None) -> list[MyBox]:
    everything = _boxes(session, club)
    states = _states(everything, now(session).date())
    chosen = everything if boxes is None else boxes
    ids = [box.id for box in chosen]
    photos = _photos(session, ids)
    counts = {
        box_id: {"paid": paid, "posted": posted, "lost": lost}
        for box_id, paid, posted, lost in session.execute(
            select(
                ClubParcel.box_id,
                func.count(),
                func.count(ClubParcel.posted_at),
                func.count().filter(ClubParcel.lost_at.is_not(None), ClubParcel.sorted_at.is_(None)),
            )
            .where(ClubParcel.box_id.in_(ids))
            .group_by(ClubParcel.box_id)
        )
    }
    none = {"paid": 0, "posted": 0, "lost": 0}
    return [
        MyBox(**_box_fields(box, photos), state=states[box.id], **counts.get(box.id, none)) for box in chosen
    ]


def my_boxes(session: Session, owner: UUID) -> list[MyBox]:
    return _my_boxes(session, _mine(session, owner))[::-1]


def my_box(session: Session, owner: UUID, box_id: UUID) -> MyBox:
    club = _mine(session, owner)
    return _my_boxes(session, club, [_my_box(session, club, box_id)])[0]


def add_box(session: Session, owner: UUID, data: ClubBoxIn) -> MyBox:
    club = _mine(session, owner, lock=True)
    if data.closes_on < now(session).date():
        raise _invalid("closes_on", "Choose today or a later day.")
    if len(_boxes(session, club)) >= MAX_BOXES:
        raise AppError(409, "too_many", f"A club can have {MAX_BOXES} boxes.")
    box = ClubBox(club_id=club.id, **data.model_dump())
    session.add(box)
    session.commit()
    return my_box(session, owner, box.id)


def update_box(session: Session, owner: UUID, box_id: UUID, data: ClubBoxIn) -> MyBox:
    box = _my_box(session, _mine(session, owner), box_id, lock=True)
    if data.closes_on != box.closes_on and data.closes_on < now(session).date():
        raise _invalid("closes_on", "Choose today or a later day.")
    for name, value in data.model_dump().items():
        setattr(box, name, value)
    session.commit()
    return my_box(session, owner, box_id)


def delete_box(session: Session, owner: UUID, box_id: UUID) -> None:
    box = _my_box(session, _mine(session, owner), box_id, lock=True)
    if session.scalar(select(func.count()).where(ClubParcel.box_id == box.id)):
        raise AppError(409, "has_parcels", "People have paid for this box, so it can't be deleted.")
    session.execute(delete(ClubBox).where(ClubBox.id == box.id))
    session.commit()


def add_photo(session: Session, owner: UUID, box_id: UUID, data: ClubPhotoIn) -> MyBox:
    _my_box(session, _mine(session, owner), box_id)
    session.commit()  # don't hold a connection while the picture is redrawn
    cleaned = photo_tools.clean(data.photo)
    box = _my_box(session, _mine(session, owner), box_id, lock=True)
    if (session.scalar(select(func.count()).where(ClubPhoto.box_id == box.id)) or 0) >= MAX_PHOTOS:
        raise AppError(409, "too_many", f"A box can have {MAX_PHOTOS} photos.")
    session.add(ClubPhoto(box_id=box.id, caption=data.caption, data=cleaned))
    session.commit()
    return my_box(session, owner, box_id)


def _my_photo(session: Session, owner: UUID, photo_id: UUID) -> ClubPhoto:
    found = session.scalar(
        select(ClubPhoto)
        .join(ClubBox, ClubBox.id == ClubPhoto.box_id)
        .join(Club, Club.id == ClubBox.club_id)
        .where(ClubPhoto.id == photo_id, Club.owner_id == owner)
    )
    if found is None:
        raise not_found()
    return found


def my_photo(session: Session, owner: UUID, photo_id: UUID) -> bytes:
    return _my_photo(session, owner, photo_id).data


def delete_photo(session: Session, owner: UUID, photo_id: UUID) -> None:
    session.delete(_my_photo(session, owner, photo_id))
    session.commit()


# ── Addresses ──


def _seal(member: ClubMember, address: ClubAddress) -> None:
    sealed = get_address_cipher().encrypt(
        address.model_dump(include=set(ClubAddress.model_fields)), member.id, member.club_id
    )
    member.key_version, member.nonce, member.ciphertext = sealed.key_version, sealed.nonce, sealed.ciphertext


def _open(member: ClubMember) -> ClubAddress | None:
    if member.ciphertext is None or member.nonce is None or member.key_version is None:
        return None
    sealed = Sealed(member.key_version, member.nonce, member.ciphertext)
    return ClubAddress.model_validate(get_address_cipher().decrypt(sealed, member.id, member.club_id))


def erase_left_addresses(session: Session) -> None:
    session.execute(
        update(ClubMember)
        .where(
            ClubMember.status == "cancelled",
            ClubMember.ciphertext.is_not(None),
            ClubMember.cancelled_at < func.now() - timedelta(days=KEEP_ADDRESS_DAYS),
        )
        .values(ciphertext=None, nonce=None, key_version=None)
    )
    session.commit()


# ── Joining, and the member's private page ──


def join(session: Session, slug: str, data: JoinIn) -> tuple[Club, ClubMember, bool]:
    """Returns whether they are new. The caller must not let the visitor see the difference."""
    club = _shown(session, slug)
    # Taking turns keeps the limit honest and makes a double click one membership.
    session.execute(select(Club.id).where(Club.id == club.id).with_for_update())
    found = session.scalar(
        select(ClubMember).where(ClubMember.club_id == club.id, ClubMember.email == data.email)
    )
    if found is not None:
        session.commit()
        return club, found, False
    if not club.accepting:
        raise AppError(409, "not_accepting", "This club isn't taking new members right now.")
    if (session.scalar(select(func.count()).where(ClubMember.club_id == club.id)) or 0) >= MAX_MEMBERS:
        raise AppError(409, "not_accepting", "This club is full.")
    member = ClubMember(id=uuid4(), club_id=club.id, email=data.email)
    _seal(member, data)
    session.add(member)
    session.commit()
    return club, member, True


def find_member(session: Session, slug: str, email: str) -> tuple[Club, ClubMember | None]:
    club = _shown(session, slug)
    return club, session.scalar(
        select(ClubMember).where(ClubMember.club_id == club.id, ClubMember.email == email)
    )


def _by_key(session: Session, slug: str, key: str, *, lock: bool = False) -> tuple[Club, ClubMember]:
    member_id = read_member_key(key)
    club = _shown(session, slug)
    query = select(ClubMember).where(ClubMember.id == member_id, ClubMember.club_id == club.id)
    member = session.scalar(query.with_for_update() if lock else query) if member_id else None
    if member is None:
        raise AppError(404, "link_invalid", "This link isn't valid. Ask for a new one on the club's page.")
    return club, member


def _report_from(club: Club, posted_at: datetime) -> date:
    return posted_at.astimezone(INDIA).date() + timedelta(days=club.wait_days)


def _membership(session: Session, club: Club, member: ClubMember) -> Membership:
    today = now(session).date()
    address = _open(member)
    parcels = []
    for parcel, title in session.execute(
        select(ClubParcel, ClubBox.title)
        .join(ClubBox, ClubBox.id == ClubParcel.box_id)
        .where(ClubParcel.member_id == member.id)
        .order_by(ClubBox.closes_on.desc(), ClubBox.id)
        .limit(24)
    ):
        report_from = _report_from(club, parcel.posted_at) if parcel.posted_at else None
        parcels.append(
            MemberParcel(
                box_id=parcel.box_id,
                title=title,
                posted_at=parcel.posted_at,
                tracking=parcel.tracking,
                can_report=report_from is not None and report_from <= today and parcel.lost_at is None,
                report_from=report_from,
                lost_at=parcel.lost_at,
                sorted_at=parcel.sorted_at,
            )
        )
    return Membership.model_validate(
        {
            "club_slug": club.slug,
            "club_name": club.name,
            "status": member.status,
            "going_to": f"{address.city} {address.pin_code}" if address else None,
            "payment_url": club.payment_url,
            "parcels": parcels,
        }
    )


def membership(session: Session, slug: str, key: str) -> Membership:
    return _membership(session, *_by_key(session, slug, key))


def change_address(session: Session, slug: str, key: str, address: ClubAddress) -> Membership:
    club, member = _by_key(session, slug, key, lock=True)
    _seal(member, address)
    session.commit()
    return _membership(session, club, member)


def _tell_owner(
    session: Session, sender: EmailSender, club: Club, subject: str, lines: list[str], path: str
) -> None:
    email = session.scalar(select(User.email).where(User.id == club.owner_id))
    session.commit()
    if email:
        mail.owner_news(sender, email, subject, lines, path)


def change_status(
    session: Session, sender: EmailSender, slug: str, key: str, status: MemberStatus
) -> Membership:
    club, member = _by_key(session, slug, key, lock=True)
    if status == member.status:
        return _membership(session, club, member)
    if status == "active" and member.ciphertext is None:
        raise AppError(409, "address_needed", "Add your address first.")
    if status == "active" and member.status == "cancelled" and not club.accepting:
        raise AppError(409, "not_accepting", "This club isn't taking new members right now.")
    if status == "active" and member.status == "cancelled":
        member.joined_at = func.now()
    member.cancelled_at = func.now() if status == "cancelled" else None
    member.status = status
    session.commit()
    session.refresh(member)
    result = _membership(session, club, member)
    address = _open(member)
    name = address.recipient_name if address else member.email
    verb = {"active": "is back", "paused": "has paused", "cancelled": "has cancelled"}[status]
    extra = {
        "active": "They'll be on your list again. Check that their Razorpay payment is running.",
        "paused": "If they pay automatically, pause it in Razorpay too. We can't do that for you yet.",
        "cancelled": "If they pay automatically, stop it in Razorpay too. We can't do that for you yet.",
    }[status]
    _tell_owner(
        session, sender, club, f"{name} {verb}", [f"{name} {verb} at {club.name}.", extra], "/club/members"
    )
    return result


def report_lost(
    session: Session, sender: EmailSender, slug: str, key: str, box_id: UUID, note: str
) -> Membership:
    club, member = _by_key(session, slug, key)
    row = session.execute(
        select(ClubParcel, ClubBox.title)
        .join(ClubBox, ClubBox.id == ClubParcel.box_id)
        .where(ClubParcel.box_id == box_id, ClubParcel.member_id == member.id)
        .with_for_update(of=ClubParcel)
    ).one_or_none()
    if row is None or row[0].posted_at is None:
        raise not_found("We couldn't find that parcel.")
    parcel, title = row
    if _report_from(club, row[0].posted_at) > now(session).date():
        raise AppError(409, "too_early", f"Give the post {club.wait_days} days first.")
    if parcel.lost_at is not None:
        return _membership(session, club, member)
    parcel.lost_at, parcel.lost_note = func.now(), note
    session.commit()
    session.refresh(parcel)
    result = _membership(session, club, member)
    address = _open(member)
    name = address.recipient_name if address else member.email
    lines = [f"{name} says {title} hasn't arrived.", *([f"They wrote: {note}"] if note else [])]
    _tell_owner(session, sender, club, f"{title} hasn't reached {name}", lines, f"/club/boxes/{box_id}/post")
    return result


# ── Members and posting day ──


def members(session: Session, owner: UUID) -> list[ClubMemberOut]:
    club = _mine(session, owner)
    rows = session.execute(
        select(ClubMember, func.count(ClubParcel.box_id))
        .outerjoin(ClubParcel, ClubParcel.member_id == ClubMember.id)
        .where(ClubMember.club_id == club.id)
        .group_by(ClubMember.id)
        .order_by(ClubMember.joined_at.desc(), ClubMember.id)
    )
    result = []
    for member, paid in rows:
        address = _open(member)
        result.append(
            ClubMemberOut.model_validate(
                {
                    "id": member.id,
                    "name": address.recipient_name if address else "Address erased",
                    "email": member.email,
                    "city": address.city if address else "",
                    "status": member.status,
                    "joined_at": member.joined_at,
                    "boxes_paid": paid,
                }
            )
        )
    return result


def remove_member(session: Session, owner: UUID, member_id: UUID) -> None:
    club = _mine(session, owner)
    session.execute(delete(ClubMember).where(ClubMember.id == member_id, ClubMember.club_id == club.id))
    session.commit()


def posting(session: Session, owner: UUID, box_id: UUID) -> Posting:
    """Everyone who has paid for this box, and active members who could still. Addresses only for the paid."""
    club = _mine(session, owner)
    box = _my_box(session, club, box_id)
    rows = []
    for member, parcel in session.execute(
        select(ClubMember, ClubParcel)
        .outerjoin(ClubParcel, (ClubParcel.member_id == ClubMember.id) & (ClubParcel.box_id == box.id))
        .where(ClubMember.club_id == club.id)
    ):
        expected = member.status == "active" and member.joined_at.astimezone(INDIA).date() <= box.closes_on
        if parcel is None and not expected:
            continue
        address = _open(member)
        rows.append(
            PostingRow.model_validate(
                {
                    "member_id": member.id,
                    "name": address.recipient_name if address else "Address erased",
                    "city": address.city if address else "",
                    "email": member.email,
                    "status": member.status,
                    "paid": parcel is not None,
                    "posted_at": parcel.posted_at if parcel else None,
                    "tracking": parcel.tracking if parcel else "",
                    "lost_at": parcel.lost_at if parcel else None,
                    "lost_note": parcel.lost_note if parcel else "",
                    "sorted_at": parcel.sorted_at if parcel else None,
                    "address": address if parcel else None,
                }
            )
        )
    log.info("club addresses opened", extra={"kind": "club_posting"})
    rows.sort(key=lambda row: (row.name.casefold(), row.email))
    return Posting(box=_my_boxes(session, club, [box])[0], rows=rows)


def change_parcels(session: Session, owner: UUID, box_id: UUID, data: ParcelsIn) -> Posting:
    club = _mine(session, owner)
    box = _my_box(session, club, box_id, lock=True)  # changes to one box take turns
    chosen = set(
        session.scalars(
            select(ClubMember.id).where(ClubMember.club_id == club.id, ClubMember.id.in_(data.member_ids))
        )
    )
    of_box = (ClubParcel.box_id == box.id, ClubParcel.member_id.in_(chosen))
    if data.action == "paid" and chosen:
        session.execute(
            insert(ClubParcel).on_conflict_do_nothing(),
            [{"box_id": box.id, "member_id": member_id} for member_id in chosen],
        )
    elif data.action == "unpaid":
        if session.scalar(select(func.count()).where(*of_box, ClubParcel.posted_at.is_not(None))):
            raise AppError(409, "already_posted", "That envelope is marked as posted. Undo that first.")
        session.execute(delete(ClubParcel).where(*of_box))
    elif data.action == "posted":
        for parcel in session.scalars(select(ClubParcel).where(*of_box, ClubParcel.posted_at.is_(None))):
            parcel.posted_at = func.now()
            if parcel.email_status == "none":
                parcel.email_status, parcel.email_attempts = "pending", 0
    elif data.action == "unposted":
        if session.scalar(select(func.count()).where(*of_box, ClubParcel.lost_at.is_not(None))):
            raise AppError(409, "reported", "This member has reported it lost, so it has to stay posted.")
        for parcel in session.scalars(select(ClubParcel).where(*of_box)):
            parcel.posted_at = None
            if parcel.email_status != "sent":  # nobody gets the same news twice
                parcel.email_status = "none"
    elif data.action == "sorted":
        session.execute(
            update(ClubParcel).where(*of_box, ClubParcel.lost_at.is_not(None)).values(sorted_at=func.now())
        )
    session.commit()
    return posting(session, owner, box_id)


def set_tracking(session: Session, owner: UUID, box_id: UUID, member_id: UUID, tracking: str) -> Posting:
    box = _my_box(session, _mine(session, owner), box_id)
    parcel = session.get(ClubParcel, (box.id, member_id))
    if parcel is None:
        raise not_found("We couldn't find that parcel.")
    parcel.tracking = tracking.strip().upper()
    session.commit()
    return posting(session, owner, box_id)


def send_posted(session: Session, sender: EmailSender, *, limit: int = 60, seconds: float = 30) -> int:
    """Send queued "it's in the post" emails. Each is locked while it's sent, so none goes out twice."""
    stop, sent, tried = time.monotonic() + seconds, 0, set[tuple[UUID, UUID]]()
    for _ in range(limit):
        if time.monotonic() > stop:
            break
        found = session.execute(
            select(ClubParcel, ClubMember, ClubBox.title, Club)
            .join(ClubMember, ClubMember.id == ClubParcel.member_id)
            .join(ClubBox, ClubBox.id == ClubParcel.box_id)
            .join(Club, Club.id == ClubBox.club_id)
            .where(ClubParcel.email_status == "pending", ClubParcel.posted_at.is_not(None))
            .order_by(ClubParcel.email_attempts, ClubParcel.posted_at, ClubParcel.member_id)
            .limit(1)
            .with_for_update(of=ClubParcel, skip_locked=True)
        ).first()
        if found is None:
            break
        parcel, member, title, club = found
        which = (parcel.box_id, parcel.member_id)
        if which in tried:  # it failed a moment ago; leave it for the next run
            break
        tried.add(which)
        key = f"club-posted-{parcel.box_id.hex}-{parcel.member_id.hex}"
        if mail.posted(sender, club, member.email, member.id, title, parcel.tracking, key):
            parcel.email_status = "sent"
            sent += 1
        else:
            parcel.email_attempts += 1
            if parcel.email_attempts >= MAX_EMAIL_ATTEMPTS:
                parcel.email_status = "failed"
        session.commit()
    session.commit()
    return sent


# ── The content kit ──


def _price(paise: int) -> str:
    rupees, rest = divmod(paise, 100)
    return f"₹{rupees:,}" + (f".{rest:02}" if rest else "")


def _planned(session: Session, club: Club, boxes: list[ClubBox], box: ClubBox) -> list[PlannedPost]:
    position = [other.id for other in boxes].index(box.id)
    starts = box.created_at.astimezone(INDIA).date()
    if position:  # a box is announced once the one before it has closed
        starts = max(starts, boxes[position - 1].closes_on + timedelta(days=1))
    price = _price(club.price_paise) + (f" ({club.price_note})" if club.price_note else "")
    photos = [(photo.id, photo.caption) for photo in _photos(session, [box.id]).get(box.id, [])]
    return posts.plan(
        club=club.name, price=price, title=box.title, description=box.description, items=box.items,
        photos=photos, starts=min(starts, box.closes_on), closes=box.closes_on, posts=box.posts_on,
    )  # fmt: skip


def content_kit(session: Session, owner: UUID, box_id: UUID) -> ContentKit:
    club = _mine(session, owner)
    boxes = _boxes(session, club)
    box = _my_box(session, club, box_id)
    return ContentKit(
        club=public_club(session, club),
        box=_my_boxes(session, club, [box])[0],
        posts=_planned(session, club, boxes, box),
        shots=posts.shots(box.items),
    )


def remind_owners(
    session: Session, sender: EmailSender, *, at: datetime | None = None, seconds: float = 20
) -> int:
    """On a day with a planned post, email the owner once, in the morning."""
    moment = at or now(session)
    if moment.hour < REMIND_FROM_HOUR:
        return 0
    stop, sent, today = time.monotonic() + seconds, 0, moment.date()
    due = session.execute(
        select(ClubBox.id, Club, User.email)
        .join(Club, Club.id == ClubBox.club_id)
        .join(User, User.id == Club.owner_id)
        .where(
            Club.reminders,
            Club.hidden_at.is_(None),
            User.status == "active",
            ClubBox.posts_on >= today,
            ClubBox.reminded_on.is_distinct_from(today),
        )
        .order_by(ClubBox.id)
    ).all()
    for box_id, club, email in due:
        if time.monotonic() > stop:
            break
        box = session.scalar(
            select(ClubBox).where(ClubBox.id == box_id).with_for_update(skip_locked=True),
            execution_options={"populate_existing": True},
        )
        if box is None or box.reminded_on == today:
            continue
        planned = [post for post in _planned(session, club, _boxes(session, club), box) if post.day == today]
        # The reveal happens the day a box is added, while the owner is already looking at it.
        if planned and planned[0].kind != "reveal" and mail.owner_news(
            sender, email, f"Today's post: {planned[0].title}",
            [f"It's a posting day for {box.title}. The picture and caption are ready to share."],
            f"/club/boxes/{box.id}/content",
        ):  # fmt: skip
            box.reminded_on = today
            sent += 1
        session.commit()
    session.commit()
    return sent
