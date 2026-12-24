"""The scheduler's one entry point. Every step is safe to repeat and to run late."""

import hmac
from typing import Annotated

from fastapi import APIRouter, Header
from sqlalchemy import text

from app.core.config import get_settings
from app.core.db import SessionDep
from app.core.errors import not_found
from app.modules.exchanges import service as exchanges

router = APIRouter(prefix="/internal", tags=["System"], include_in_schema=False)


@router.post("/tick")
def tick(session: SessionDep, secret: Annotated[str, Header(alias="X-Tick-Secret")] = "") -> dict[str, int]:
    expected = get_settings().tick_secret.get_secret_value()
    if not hmac.compare_digest(secret.encode(), expected.encode()):
        raise not_found()
    advanced = exchanges.advance_due(session)
    session.execute(text("DELETE FROM rate_limits WHERE window_start < now() - interval '7 days'"))
    session.execute(text("DELETE FROM one_time_tokens WHERE expires_at < now() - interval '7 days'"))
    session.execute(text("DELETE FROM refresh_tokens WHERE expires_at < now() - interval '7 days'"))
    session.commit()
    return {"exchanges_advanced": advanced}
