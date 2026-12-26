from datetime import timedelta
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import AfterValidator, AwareDatetime, BaseModel, Field, model_validator

from app.core.catalog import CoverKey, Description, ExchangeName, StateCode, Theme, clean_text
from app.modules.boxes.schemas import BoxOut
from app.modules.matching.schemas import Need, OwnDestination
from app.modules.sending.schemas import Incoming
from app.modules.shipping.tariff import PostageEstimate
from app.modules.users.schemas import Person

Status = Literal["open", "voting", "review", "matched", "completed", "cancelled"]
Parcel = Literal["none", "unopened", "opened", "sent"]
JoinBlock = Literal["closed", "full", "outside_region", "state_needed", "email_not_verified", "owes_a_box"]


def _budgets(amounts: list[int]) -> list[int]:
    if len(set(amounts)) != len(amounts):
        raise ValueError("Each budget must be different.")
    if any(a % 100 or not 10_000 <= a <= 1_000_000 for a in amounts):
        raise ValueError("Use whole rupees between ₹100 and ₹10,000.")
    if not 2 <= len(amounts) <= 5:
        raise ValueError("Offer 2 to 5 budgets.")
    return sorted(amounts)


PACKING_TIME = timedelta(days=3)
Budgets = Annotated[list[int], AfterValidator(_budgets)]
States = Annotated[
    list[StateCode], Field(min_length=1, max_length=36), AfterValidator(lambda v: sorted(set(v)))
]
Ceiling = Annotated[int, Field(ge=10_000, le=10_000_000)]


class Dates(BaseModel):
    """The budget is settled first, then people pack, then they are matched. Later gaps are for the post."""

    join_deadline: AwareDatetime
    voting_deadline: AwareDatetime
    matching_at: AwareDatetime
    dispatch_deadline: AwareDatetime
    delivery_deadline: AwareDatetime

    @model_validator(mode="after")
    def in_order(self) -> Self:
        if self.voting_deadline < self.join_deadline:
            raise ValueError("Voting can't close before joining does.")
        if self.matching_at < self.voting_deadline + PACKING_TIME:
            raise ValueError("Leave at least 3 days after voting for people to pack.")
        if self.dispatch_deadline < self.matching_at + timedelta(days=3):
            raise ValueError("Give people at least 3 days to post their box.")
        if self.delivery_deadline < self.dispatch_deadline + timedelta(days=4):
            raise ValueError("Allow at least 4 days for the post.")
        return self


class ExchangeCreate(BaseModel):
    name: ExchangeName
    description: Description = ""
    theme: Theme
    cover_key: CoverKey
    visibility: Literal["public", "private"]
    allowed_states: States | None = None
    min_participants: Annotated[int, Field(ge=3, le=500)]
    max_participants: Annotated[int, Field(ge=3, le=500)]
    budgets_paise: Budgets
    dates: Dates

    @model_validator(mode="after")
    def room_for_the_minimum(self) -> Self:
        if self.max_participants < self.min_participants:
            raise ValueError("The most can't be lower than the fewest.")
        return self


class ExchangeUpdate(BaseModel):
    """Only the fields that are sent are changed."""

    name: ExchangeName | None = None
    description: Description | None = None
    theme: Theme | None = None
    cover_key: CoverKey | None = None
    max_participants: Annotated[int, Field(ge=3, le=500)] | None = None
    budgets_paise: Budgets | None = None
    dates: Dates | None = None


class MembershipIn(BaseModel):
    max_total_paise: Ceiling | None = None


class LeaveIn(BaseModel):
    """Needed only after matching. Administrators can see it; other members can't."""

    reason: Literal["budget", "postage", "time", "other"] | None = None


class RematchIn(BaseModel):
    reason: Annotated[str, AfterValidator(clean_text), Field(min_length=5, max_length=300)]


class MatchStatus(BaseModel):
    """Deliberately says nothing about who has whom."""

    status: Status
    participant_count: int


class VoteIn(BaseModel):
    option_id: UUID


class MemberOut(Person):
    city: str | None
    state_code: StateCode | None


class BudgetOut(BaseModel):
    id: UUID
    amount_paise: int
    votes: int


class Budgeting(BaseModel):
    options: list[BudgetOut]
    postage: PostageEstimate
    my_option_id: UUID | None


class Result(BaseModel):
    winning_amount_paise: int
    tied: bool
    options: list[BudgetOut]


class ExchangeCard(BaseModel):
    slug: str
    name: str
    description: str
    theme: Theme
    cover_key: CoverKey
    visibility: Literal["public", "private"]
    allowed_states: list[StateCode] | None
    status: Status
    cancel_reason: Literal["too_few_people", "creator", "no_match", "admin"] | None
    member_count: int
    min_participants: int
    max_participants: int
    budgets_paise: list[int]
    winning_amount_paise: int | None
    dates: Dates
    postage: PostageEstimate


class Viewer(BaseModel):
    """What applies to the person asking, and to nobody else."""

    is_member: bool = False
    is_creator: bool = False
    max_total_paise: int | None
    box: BoxOut | None  # what they have packed
    needs: list[Need]  # what is still missing before this member can be matched
    destination: OwnDestination | None  # where a gift to this member goes
    parcel: Parcel  # the one that shows who they give to
    backup_parcel: Parcel  # a second one, for volunteers
    backup_volunteer: bool
    incoming: Incoming | None  # their own gift, once people are matched
    join_block: JoinBlock | None


class ExchangeDetail(ExchangeCard):
    creator: Person | None  # null once they have deleted their account
    budgeting: Budgeting
    viewer: Viewer
    invite_token: str | None  # private exchanges, creator only


class ExchangePage(BaseModel):
    items: list[ExchangeCard]
    next_cursor: str | None
