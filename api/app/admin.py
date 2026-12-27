"""Grants or removes administrator access, forgives boxes someone never sent, and takes mail clubs offline.

Deliberately not possible through the API.

Usage: python -m app.admin grant|revoke|forgive EMAIL
       python -m app.admin hide-club|show-club NAME_IN_ITS_LINK
"""

import sys
from datetime import UTC, datetime

from sqlalchemy import select

from app.core.db import get_session_factory
from app.modules.auth import repository
from app.modules.clubs.models import Club


def main(arguments: list[str]) -> str:
    match arguments:
        case ["grant" | "revoke" | "forgive" as action, email]:
            with get_session_factory().begin() as session:
                user = repository.user_by_email(session, email.strip().lower())
                if user is None or user.status != "active" or user.email_verified_at is None:
                    raise SystemExit("There's no active, confirmed account with that email.")
                if action == "forgive":
                    user.forgiven_at = datetime.now(UTC)
                else:
                    user.role = "admin" if action == "grant" else "member"
            return f"Done: {action}."
        case ["hide-club" | "show-club" as action, slug]:
            with get_session_factory().begin() as session:
                club = session.scalar(select(Club).where(Club.slug == slug.strip().lower()))
                if club is None:
                    raise SystemExit("There's no club with that link.")
                club.hidden_at = datetime.now(UTC) if action == "hide-club" else None
            return f"Done: {action}."
    raise SystemExit(__doc__)


if __name__ == "__main__":
    print(main(sys.argv[1:]))
