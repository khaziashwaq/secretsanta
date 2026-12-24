from alembic import context

from app.core.db import get_engine
from app.models import Base

# Migrations run online only; every environment has a database to connect to.
with get_engine().connect() as connection:
    context.configure(connection=connection, target_metadata=Base.metadata, compare_server_default=True)
    with context.begin_transaction():
        context.run_migrations()
