import logging
import time
from collections.abc import Iterable
from datetime import datetime, timedelta
from typing import cast
from uuid import UUID, uuid4

from sqlalchemy import delete, func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.modules.auth.models import User
from app.modules.exchanges.models import Exchange
from app.modules.notifications.email import EmailSender, compose
from app.modules.notifications.messages import Kind, render
from app.modules.notifications.models import Notification
from app.modules.notifications.schemas import NotificationOut

log = logging.getLogger("app.email")
MAX_ATTEMPTS = 7  # with the growing delays, about a day


def notify(session: Session, users: Iterable[UUID], kind: Kind, exchange_id: UUID, once: str = "") -> None:
    """Queue news as part of the caller's transaction. The same news for the same person is kept once."""
    rows = [
        {
            "id": uuid4(),
            "user_id": user,
            "exchange_id": exchange_id,
            "kind": kind,
            "dedupe_key": f"{kind}:{exchange_id}:{user}:{once}",
        }
        for user in users
    ]
    if rows:
        session.execute(insert(Notification).on_conflict_do_nothing(), rows)


def recent(session: Session, user_id: UUID) -> list[NotificationOut]:
    rows = session.execute(
        select(Notification, Exchange)
        .join(Exchange, Exchange.id == Notification.exchange_id)
        .where(Notification.user_id == user_id)
        .order_by(Notification.created_at.desc(), Notification.id)
        .limit(20)
    )
    result = []
    for row, exchange in rows:
        message = render(cast(Kind, row.kind), exchange)
        result.append(
            NotificationOut(
                id=row.id,
                title=message.title,
                text=message.lines[0],
                link_text=message.button,
                path=message.path,
                is_read=row.read_at is not None,
                created_at=row.created_at,
            )
        )
    return result


def mark_read(session: Session, user_id: UUID, until: datetime) -> None:
    session.execute(
        update(Notification)
        .where(
            Notification.user_id == user_id, Notification.read_at.is_(None), Notification.created_at <= until
        )
        .values(read_at=func.now())
    )
    session.commit()


def erase(session: Session, user_id: UUID) -> None:
    session.execute(delete(Notification).where(Notification.user_id == user_id))


def _outdated(kind: str, exchange: Exchange) -> bool:
    """True if the email would now be wrong, because sending it was delayed."""
    match kind:
        case "reminder":
            return exchange.status not in ("voting", "review")
        case "budget_decided":
            return exchange.status != "review"
        case "matched" | "new_recipient" | "send_reminder" | "backup" | "nobody_left":
            return exchange.status != "matched"
    return False


def send_pending(session: Session, sender: EmailSender, *, limit: int = 40, seconds: float = 45) -> int:
    """Send queued emails, parcels first, then oldest first.

    Each is locked while it is sent, so two runs never send it twice.
    """
    settings = get_settings()
    stop, sent = time.monotonic() + seconds, 0
    for _ in range(limit):
        if time.monotonic() > stop:
            break
        found = session.execute(
            select(Notification, Exchange, User.email)
            .join(Exchange, Exchange.id == Notification.exchange_id)
            .join(User, User.id == Notification.user_id)
            .where(
                Notification.email_status == "pending", Notification.next_attempt_at <= func.clock_timestamp()
            )
            .order_by(
                Notification.kind.in_(["matched", "new_recipient", "backup"]).desc(),
                Notification.next_attempt_at,
                Notification.created_at,
            )
            .limit(1)
            .with_for_update(of=Notification, skip_locked=True)
        ).first()
        if found is None:
            break
        row, exchange, email = found
        if _outdated(row.kind, exchange):
            row.email_status = "skipped"
            session.commit()
            continue
        message = render(cast(Kind, row.kind), exchange)
        text, body = compose(message.lines, message.button, settings.web_origin + message.path)
        try:
            # The key lets the provider recognise a repeat if we crash before recording success.
            sender.send(email, message.title, text, body, key=str(row.id))
            row.email_status = "sent"
            sent += 1
        except Exception as exc:
            row.attempts += 1
            row.email_status = "failed" if row.attempts >= MAX_ATTEMPTS else "pending"
            row.next_attempt_at = func.clock_timestamp() + timedelta(minutes=15 * 2**row.attempts)
            log.error("email failed", extra={"kind": row.kind, "error": type(exc).__name__})
        session.commit()
    session.commit()
    return sent
