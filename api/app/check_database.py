"""Proves that the configured database works. Everything it writes is undone, so it is safe on production.

Usage: python -m app.check_database
"""

from datetime import UTC, datetime
from uuid import uuid4

from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app import models  # noqa: F401  (every table must be known before one is used)
from app.core.db import get_engine
from app.modules.auth.models import User


def main() -> None:
    engine = get_engine()
    host = engine.url.host or "a local socket"
    with engine.connect() as connection:
        version = connection.execute(text("SHOW server_version")).scalar_one()
        # Asked of our own side, because Neon's front door hides it from the database.
        encrypted = connection.connection.driver_connection.pgconn.ssl_in_use  # type: ignore[union-attr]
        current = MigrationContext.configure(connection).get_current_revision()
    print(f"Connected to {host}, PostgreSQL {version}, {'encrypted' if encrypted else 'NOT encrypted'}")

    newest = ScriptDirectory.from_config(Config("alembic.ini")).get_current_head()
    if current != newest:
        raise SystemExit(f"Tables are at {current}, but the code needs {newest}. Run: alembic upgrade head")
    print(f"Tables are up to date ({current})")

    email = f"check-{uuid4()}@example.com"
    with engine.connect() as connection, Session(connection) as session:
        session.add(User(email=email, adult_attested_at=datetime.now(UTC), terms_version="check"))
        session.flush()
        session.expire_all()
        if session.scalar(select(User.email).where(User.email == email)) != email:
            raise SystemExit("What was written could not be read back.")
        session.rollback()
        connection.rollback()
    with engine.connect() as connection:
        if connection.execute(select(User.id).where(User.email == email)).first():
            raise SystemExit("The test row was not undone.")
    print("Wrote a test account, read it back, and undid it")


if __name__ == "__main__":
    main()
