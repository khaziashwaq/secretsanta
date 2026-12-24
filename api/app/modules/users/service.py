import re
import secrets
from uuid import UUID, uuid4

from sqlalchemy import delete, exists, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.crypto import Sealed, get_address_cipher
from app.core.errors import AppError, not_found
from app.modules.auth.models import User
from app.modules.users.models import Address, UserProfile
from app.modules.users.schemas import RESERVED, AddressIn, AddressOut, Me, ProfileUpdate, PublicProfile

MAX_ADDRESSES = 5
SEALED_FIELDS = {"recipient_name", "phone", "line1", "line2", "landmark"}


def create_profile(session: Session, user_id: UUID, display_name: str) -> UserProfile:
    """Pick a free username from the display name. The person can change it later."""
    base = re.sub(r"[^a-z0-9]+", "_", display_name.lower()).strip("_")[:16] or "friend"
    if base in RESERVED:
        base = "friend"
    while True:
        username = f"{base}_{secrets.randbelow(900_000) + 100_000}"
        if not session.scalar(select(exists().where(UserProfile.username == username))):
            break
    profile = UserProfile(user_id=user_id, username=username, display_name=display_name)
    session.add(profile)
    session.flush()
    return profile


def _profile(session: Session, user_id: UUID) -> UserProfile:
    return session.get_one(UserProfile, user_id)


def get_me(session: Session, user: User) -> Me:
    profile = _profile(session, user.id)
    return Me.model_validate(
        {
            **{c.key: getattr(profile, c.key) for c in UserProfile.__table__.columns},
            "id": user.id,
            "email": user.email,
            "email_verified": user.email_verified_at is not None,
            "is_admin": user.role == "admin",
        }
    )


def update_me(session: Session, user: User, data: ProfileUpdate) -> Me:
    profile = _profile(session, user.id)
    for name, value in data.model_dump(exclude_unset=True).items():
        setattr(profile, name, value)
    overlap = set(profile.liked_categories) & set(profile.disliked_categories)
    if overlap:
        session.rollback()
        message = "Something can't be both liked and disliked."
        raise AppError(422, "invalid_input", message, {"disliked_categories": message})
    try:
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        message = "That username isn't available."
        raise AppError(409, "username_taken", message, {"username": message}) from exc
    return get_me(session, user)


def get_public_profile(session: Session, username: str) -> PublicProfile:
    profile = session.scalar(
        select(UserProfile)
        .join(User, User.id == UserProfile.user_id)
        .where(
            UserProfile.username == username.lower(),
            User.status == "active",
            User.email_verified_at.is_not(None),
        )
    )
    if profile is None:
        raise not_found("We couldn't find that person.")
    return PublicProfile.model_validate(profile, from_attributes=True)


def hold_account(session: Session, user_id: UUID, *, alone: bool = False) -> None:
    """Holds off the account's deletion until this request is done, and refuses if it came first.

    `alone` also makes this person's requests take turns.
    """
    query = select(User.id).where(User.id == user_id, User.status == "active")
    lock = query.with_for_update(key_share=True) if alone else query.with_for_update(read=True)
    if session.scalar(lock) is None:
        raise AppError(401, "not_signed_in", "Please log in.")


def erase_personal_data(session: Session, user_id: UUID) -> None:
    session.execute(delete(Address).where(Address.user_id == user_id))
    session.execute(delete(UserProfile).where(UserProfile.user_id == user_id))


# ── Addresses ──


def _open(address: Address) -> AddressOut:
    sealed = Sealed(address.key_version, address.nonce, address.ciphertext)
    private = get_address_cipher().decrypt(sealed, address.id, address.user_id)
    return AddressOut.model_validate(
        {
            **private,
            "id": address.id,
            "city": address.city,
            "state_code": address.state_code,
            "pin_code": address.pin_code,
            "is_default": address.is_default,
        }
    )


def _fill(address: Address, data: AddressIn) -> None:
    sealed = get_address_cipher().encrypt(data.model_dump(include=SEALED_FIELDS), address.id, address.user_id)
    address.key_version, address.nonce, address.ciphertext = (
        sealed.key_version,
        sealed.nonce,
        sealed.ciphertext,
    )
    address.city, address.state_code, address.pin_code = data.city, data.state_code, data.pin_code


def _lock_owner(session: Session, user_id: UUID) -> None:
    """Address changes for one person happen in turn, which keeps the limit and the default honest."""
    hold_account(session, user_id, alone=True)


def _own_address(session: Session, user_id: UUID, address_id: UUID) -> Address:
    address = session.scalar(select(Address).where(Address.id == address_id, Address.user_id == user_id))
    if address is None:
        raise not_found("We couldn't find that address.")
    return address


def _clear_default(session: Session, user_id: UUID) -> None:
    session.execute(
        update(Address).where(Address.user_id == user_id, Address.is_default).values(is_default=False)
    )


def list_addresses(session: Session, user_id: UUID) -> list[AddressOut]:
    rows = session.scalars(
        select(Address)
        .where(Address.user_id == user_id)
        .order_by(Address.is_default.desc(), Address.created_at)
    )
    return [_open(row) for row in rows]


def add_address(session: Session, user_id: UUID, data: AddressIn) -> AddressOut:
    _lock_owner(session, user_id)
    count = session.scalar(select(func.count()).select_from(Address).where(Address.user_id == user_id)) or 0
    if count >= MAX_ADDRESSES:
        raise AppError(409, "too_many_addresses", f"You can save up to {MAX_ADDRESSES} addresses.")
    address = Address(id=uuid4(), user_id=user_id, is_default=data.is_default or count == 0)
    if address.is_default:
        _clear_default(session, user_id)
    _fill(address, data)
    session.add(address)
    session.commit()
    return _open(address)


def replace_address(session: Session, user_id: UUID, address_id: UUID, data: AddressIn) -> AddressOut:
    _lock_owner(session, user_id)
    address = _own_address(session, user_id, address_id)
    if data.is_default and not address.is_default:
        _clear_default(session, user_id)
        address.is_default = True
    _fill(address, data)
    session.commit()
    return _open(address)


def delete_address(session: Session, user_id: UUID, address_id: UUID) -> None:
    _lock_owner(session, user_id)
    address = _own_address(session, user_id, address_id)
    session.delete(address)
    session.flush()
    if address.is_default:
        heir = session.scalar(
            select(Address).where(Address.user_id == user_id).order_by(Address.created_at).limit(1)
        )
        if heir:
            heir.is_default = True
    session.commit()
