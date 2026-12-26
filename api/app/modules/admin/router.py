from datetime import timedelta
from uuid import UUID

from fastapi import APIRouter

from app.core.db import SessionDep, get_session_factory
from app.core.ratelimit import enforce
from app.modules.admin import service
from app.modules.admin.schemas import Overview, ReportIn, ResolveProblem, ResolveReport
from app.modules.auth.dependencies import AdminUser, VerifiedUser
from app.modules.boxes.schemas import ReviewBox

router = APIRouter(tags=["Trust and administration"])


@router.post("/reports", status_code=204)
def report(data: ReportIn, user: VerifiedUser, session: SessionDep) -> None:
    session.commit()
    enforce(get_session_factory(), f"report:{user.id}", 10, timedelta(days=1))
    service.report(session, user, data)


@router.get("/admin/overview")
def overview(_: AdminUser, session: SessionDep) -> Overview:
    return service.overview(session)


@router.post("/admin/reports/{report_id}/resolve", status_code=204)
def resolve_report(report_id: UUID, data: ResolveReport, admin: AdminUser, session: SessionDep) -> None:
    service.resolve_report(session, admin, report_id, data)


@router.post("/admin/problems/{problem_id}/resolve", status_code=204)
def resolve_problem(problem_id: UUID, data: ResolveProblem, admin: AdminUser, session: SessionDep) -> None:
    service.resolve_problem(session, admin, problem_id, data)


@router.post("/admin/boxes/{box_id}/review", status_code=204)
def review_box(box_id: UUID, data: ReviewBox, admin: AdminUser, session: SessionDep) -> None:
    service.review_box(session, admin, box_id, data)
