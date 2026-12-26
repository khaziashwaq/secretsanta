from datetime import timedelta
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Header, Query, Request, Response
from sqlalchemy.orm import Session

from app.core.catalog import StateCode, Theme
from app.core.db import SessionDep, get_session_factory
from app.core.ratelimit import enforce
from app.core.request import client_ip
from app.modules.auth.dependencies import AdminUser, CurrentUser, OptionalUser, VerifiedUser
from app.modules.boxes.schemas import BoxIn
from app.modules.exchanges import queries, service
from app.modules.exchanges.schemas import (
    Budgeting,
    ExchangeCard,
    ExchangeCreate,
    ExchangeDetail,
    ExchangePage,
    ExchangeUpdate,
    LeaveIn,
    MatchStatus,
    MemberOut,
    MembershipIn,
    RematchIn,
    Result,
    VoteIn,
)
from app.modules.matching.schemas import AssignmentKind, AssignmentOut
from app.modules.sending.schemas import FullAddress, ProblemIn, ReceivedIn, SentIn, VolunteerIn

router = APIRouter(prefix="/exchanges", tags=["Exchanges"])
# Sent as a header, so an invitation never appears in an address or a log.
Invite = Annotated[str | None, Header(alias="X-Invite", max_length=100)]


def _limit(session: Session, bucket: str, limit: int, window: timedelta) -> None:
    # Hand back this request's connection first: the counter uses its own, and requests that each
    # hold one while waiting for another can use up the pool.
    session.commit()
    enforce(get_session_factory(), bucket, limit, window)


@router.get("")
def discover(
    session: SessionDep,
    q: Annotated[str, Query(max_length=80)] = "",
    theme: Theme | None = None,
    state: StateCode | None = None,
    budget_max_paise: Annotated[int | None, Query(ge=0, le=1_000_000)] = None,
    sort: queries.Sort = "closing",
    cursor: Annotated[str | None, Query(max_length=200)] = None,
    limit: Annotated[int, Query(ge=1, le=50)] = 12,
) -> ExchangePage:
    return queries.discover(
        session,
        q=q,
        theme=theme,
        state=state,
        budget_max_paise=budget_max_paise,
        sort=sort,
        cursor=cursor,
        limit=limit,
    )


@router.post("", status_code=201)
def create(
    data: ExchangeCreate,
    user: VerifiedUser,
    session: SessionDep,
    idempotency_key: Annotated[UUID, Header(alias="Idempotency-Key")],
) -> ExchangeDetail:
    _limit(session, f"create-exchange:{user.id}", 20, timedelta(days=1))
    return service.create(session, user, data, idempotency_key)


# Slugs always end in a random part, so none can be "mine".
@router.get("/mine")
def mine(user: CurrentUser, session: SessionDep) -> list[ExchangeCard]:
    return service.list_mine(session, user)


@router.get("/{slug}")
def read(
    slug: str, request: Request, user: OptionalUser, session: SessionDep, invite: Invite = None
) -> ExchangeDetail:
    if invite:
        _limit(session, f"invite:{client_ip(request)}", 300, timedelta(hours=1))
    return service.read(session, slug, user, invite)


@router.patch("/{slug}")
def update(slug: str, data: ExchangeUpdate, user: VerifiedUser, session: SessionDep) -> ExchangeDetail:
    return service.update(session, slug, user, data)


@router.post("/{slug}/cancel")
def cancel(slug: str, user: CurrentUser, session: SessionDep) -> ExchangeDetail:
    return service.cancel(session, slug, user)


@router.post("/{slug}/invite")
def renew_invite(slug: str, user: CurrentUser, session: SessionDep) -> ExchangeDetail:
    """Replace the invitation link. Earlier links stop working."""
    return service.renew_invite(session, slug, user)


@router.get("/{slug}/members")
def list_members(slug: str, user: CurrentUser, session: SessionDep) -> list[MemberOut]:
    return service.list_members(session, slug, user)


@router.post("/{slug}/join")
def join(
    slug: str, data: MembershipIn, user: CurrentUser, session: SessionDep, invite: Invite = None
) -> ExchangeDetail:
    """Joining when already a member changes nothing, so retries are safe."""
    _limit(session, f"join:{user.id}", 60, timedelta(hours=1))
    return service.join(session, slug, user, invite, data.max_total_paise)


@router.patch("/{slug}/membership")
def set_ceiling(slug: str, data: MembershipIn, user: CurrentUser, session: SessionDep) -> ExchangeDetail:
    return service.set_ceiling(session, slug, user, data.max_total_paise)


@router.post("/{slug}/leave", status_code=204)
def leave(slug: str, user: CurrentUser, session: SessionDep, data: LeaveIn | None = None) -> Response:
    """Free before matching. Afterwards it needs a reason, and someone else takes over the box."""
    service.leave(session, slug, user, data.reason if data else None)
    return Response(status_code=204)


@router.get("/{slug}/budgets")
def budgets(slug: str, user: OptionalUser, session: SessionDep, invite: Invite = None) -> Budgeting:
    return service.read_budgets(session, slug, user, invite)


@router.put("/{slug}/box")
def pack(slug: str, data: BoxIn, user: CurrentUser, session: SessionDep) -> ExchangeDetail:
    """Show the box you've packed. Only people who have done this are matched."""
    _limit(session, f"box:{user.id}", 30, timedelta(hours=1))
    return service.pack(session, slug, user, data)


@router.post("/{slug}/votes")
def vote(slug: str, data: VoteIn, user: CurrentUser, session: SessionDep) -> Budgeting:
    _limit(session, f"vote:{user.id}", 120, timedelta(hours=1))
    return service.vote(session, slug, user, data.option_id)


@router.get("/{slug}/results")
def results(slug: str, user: OptionalUser, session: SessionDep, invite: Invite = None) -> Result:
    return service.read_result(session, slug, user, invite)


@router.get("/{slug}/my-assignment")
def read_assignment(
    slug: str, user: CurrentUser, session: SessionDep, kind: AssignmentKind = "primary"
) -> AssignmentOut:
    """The person this member gives to. There is no way to ask who gives to you."""
    return service.read_assignment(session, slug, user, kind)


@router.post("/{slug}/my-assignment/open")
def open_parcel(
    slug: str, user: CurrentUser, session: SessionDep, kind: AssignmentKind = "primary"
) -> AssignmentOut:
    return service.open_parcel(session, slug, user, kind)


@router.post("/{slug}/my-assignment/address")
def open_address(
    slug: str, user: CurrentUser, session: SessionDep, kind: AssignmentKind = "primary"
) -> FullAddress:
    """A POST because each opening is recorded."""
    _limit(session, f"address:{user.id}", 30, timedelta(hours=1))
    return service.open_address(session, slug, user, kind)


@router.post("/{slug}/my-assignment/sent")
def mark_sent(
    slug: str, data: SentIn, user: CurrentUser, session: SessionDep, kind: AssignmentKind = "primary"
) -> AssignmentOut:
    return service.mark_sent(session, slug, user, kind, data)


@router.post("/{slug}/received")
def mark_received(slug: str, data: ReceivedIn, user: CurrentUser, session: SessionDep) -> ExchangeDetail:
    return service.mark_received(session, slug, user, data.thank_you)


@router.post("/{slug}/problem")
def report_problem(slug: str, data: ProblemIn, user: CurrentUser, session: SessionDep) -> ExchangeDetail:
    return service.report_problem(session, slug, user, data)


@router.put("/{slug}/volunteer")
def volunteer(slug: str, data: VolunteerIn, user: CurrentUser, session: SessionDep) -> ExchangeDetail:
    """Offer to send a second box if someone else's sender lets them down."""
    return service.volunteer(session, slug, user, data.volunteer)


@router.post("/{slug}/match")
def match_now(slug: str, _: AdminUser, session: SessionDep) -> MatchStatus:
    return service.match_now(session, slug)


@router.post("/{slug}/rematch")
def rematch(slug: str, data: RematchIn, admin: AdminUser, session: SessionDep) -> MatchStatus:
    return service.rematch(session, slug, admin, data.reason)
