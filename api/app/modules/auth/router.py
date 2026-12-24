from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Cookie, Depends, Request, Response

from app.core.config import get_settings
from app.core.db import SessionDep, get_session_factory
from app.core.errors import AppError
from app.core.ratelimit import enforce
from app.core.request import client_ip
from app.modules.auth import service
from app.modules.auth.schemas import (
    EmailIn,
    LoginIn,
    MessageOut,
    RegisterIn,
    ResetPasswordIn,
    SessionOut,
    TokenIn,
)
from app.modules.notifications.email import EmailSender, get_email_sender

router = APIRouter(prefix="/auth", tags=["Authentication"])

COOKIE = "secretly_refresh"
COOKIE_PATH = "/api/v1/auth"
HOUR = timedelta(hours=1)
QUARTER = timedelta(minutes=15)

Sender = Annotated[EmailSender, Depends(get_email_sender)]
RefreshCookie = Annotated[str | None, Cookie(alias=COOKIE)]


def _limit(bucket: str, limit: int, window: timedelta) -> None:
    enforce(get_session_factory(), bucket, limit, window)


def _limit_email_sending(request: Request, email: str) -> None:
    # Per-IP limits are generous because Indian mobile networks and hostels share addresses.
    _limit(f"mail-ip:{client_ip(request)}", 40, HOUR)
    _limit(f"mail-to:{email}", 5, HOUR)


def _set_cookie(response: Response, value: str) -> None:
    settings = get_settings()
    response.set_cookie(
        COOKIE,
        value,
        max_age=settings.refresh_token_days * 86400,
        path=COOKIE_PATH,
        httponly=True,
        secure=settings.is_production,
        samesite="lax",
    )


def _session(response: Response, issued: service.IssuedSession) -> SessionOut:
    _set_cookie(response, issued.refresh_token)
    return SessionOut(access_token=issued.access_token, expires_in=issued.expires_in)


@router.post("/register", status_code=202)
def register(
    data: RegisterIn, request: Request, session: SessionDep, tasks: BackgroundTasks, sender: Sender
) -> MessageOut:
    _limit_email_sending(request, data.email)
    service.register(session, data, tasks.add_task, sender)
    return MessageOut(message="Check your email to continue.")


@router.post("/login")
def login(data: LoginIn, request: Request, response: Response, session: SessionDep) -> SessionOut:
    ip = client_ip(request)
    _limit(f"login-ip:{ip}", 100, QUARTER)
    _limit(f"login-pair:{data.email}:{ip}", 10, QUARTER)
    _limit(f"login-email:{data.email}", 100, HOUR)
    return _session(response, service.login(session, data.email, data.password))


@router.post("/refresh")
def refresh(response: Response, session: SessionDep, token: RefreshCookie = None) -> SessionOut:
    return _session(response, service.refresh(session, token))


@router.post("/logout", status_code=204)
def logout(response: Response, session: SessionDep, token: RefreshCookie = None) -> None:
    service.logout(session, token)
    response.delete_cookie(COOKIE, path=COOKIE_PATH)


@router.post("/verify-email", status_code=204)
def verify_email(data: TokenIn, session: SessionDep) -> None:
    service.verify_email(session, data.token)


@router.post("/resend-verification", status_code=202)
def resend_verification(
    data: EmailIn, request: Request, session: SessionDep, tasks: BackgroundTasks, sender: Sender
) -> MessageOut:
    _limit_email_sending(request, data.email)
    service.resend_verification(session, data.email, tasks.add_task, sender)
    return MessageOut(message="If that account still needs confirming, a new link is on its way.")


@router.post("/forgot-password", status_code=202)
def forgot_password(
    data: EmailIn, request: Request, session: SessionDep, tasks: BackgroundTasks, sender: Sender
) -> MessageOut:
    _limit_email_sending(request, data.email)
    service.forgot_password(session, data.email, tasks.add_task, sender)
    return MessageOut(message="If there's an account for that email, a link is on its way.")


@router.post("/reset-password", status_code=204)
def reset_password(data: ResetPasswordIn, request: Request, session: SessionDep) -> None:
    _limit(f"reset-ip:{client_ip(request)}", 40, HOUR)
    service.reset_password(session, data.token, data.password)


@router.get("/google/start", status_code=501, responses={501: {"description": "Not switched on yet"}})
@router.get("/google/callback", status_code=501, include_in_schema=False)
def google_sign_in() -> None:
    raise AppError(501, "google_not_configured", "Google sign-in isn't available yet.")
