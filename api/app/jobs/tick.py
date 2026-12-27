"""The scheduler's one entry point. Every step is safe to repeat and to run late."""

import hmac
from typing import Annotated

from fastapi import APIRouter, Depends, Header
from sqlalchemy import text

from app.core.config import get_settings
from app.core.db import SessionDep
from app.core.errors import not_found
from app.modules.clubs import service as clubs
from app.modules.exchanges import service as exchanges
from app.modules.matching import service as matching
from app.modules.notifications import service as notifications
from app.modules.notifications.email import EmailSender, get_email_sender

router = APIRouter(prefix="/internal", tags=["System"], include_in_schema=False)


@router.post("/tick")
def tick(
    session: SessionDep,
    sender: Annotated[EmailSender, Depends(get_email_sender)],
    secret: Annotated[str, Header(alias="X-Tick-Secret")] = "",
) -> dict[str, int]:
    expected = get_settings().tick_secret.get_secret_value()
    if not hmac.compare_digest(secret.encode(), expected.encode()):
        raise not_found()
    advanced = exchanges.advance_due(session)
    matching.remind(session, session.execute(text("SELECT now()")).scalar_one())
    session.commit()
    sent = notifications.send_pending(session, sender)
    sent += clubs.send_posted(session, sender) + clubs.remind_owners(session, sender)
    clubs.erase_left_addresses(session)
    session.execute(text("DELETE FROM rate_limits WHERE window_start < now() - interval '7 days'"))
    session.execute(text("DELETE FROM one_time_tokens WHERE expires_at < now() - interval '7 days'"))
    session.execute(text("DELETE FROM refresh_tokens WHERE expires_at < now() - interval '7 days'"))
    session.commit()
    return {"exchanges_advanced": advanced, "emails_sent": sent}
