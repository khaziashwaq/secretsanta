"""Grants or removes administrator access. Deliberately not possible through the API.

Usage: python -m app.admin grant|revoke EMAIL
"""

import sys

from app.core.db import get_session_factory
from app.modules.auth import repository


def main(arguments: list[str]) -> str:
    match arguments:
        case ["grant" | "revoke" as action, email]:
            with get_session_factory().begin() as session:
                user = repository.user_by_email(session, email.strip().lower())
                if user is None or user.status != "active" or user.email_verified_at is None:
                    raise SystemExit("There's no active, confirmed account with that email.")
                user.role = "admin" if action == "grant" else "member"
            return f"Done: {action}."
    raise SystemExit(__doc__)


if __name__ == "__main__":
    print(main(sys.argv[1:]))
