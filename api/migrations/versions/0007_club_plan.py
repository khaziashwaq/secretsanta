"""club plan"""

import sqlalchemy as sa
from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Clubs made before there was a price were promised they'd be free, so they stay free.
    op.add_column("clubs", sa.Column("plan", sa.Text(), server_default="founder", nullable=False))
    op.alter_column("clubs", "plan", server_default="free")
    op.create_check_constraint(op.f("ck_clubs_plan"), "clubs", "plan IN ('free','paid','founder')")


def downgrade() -> None:
    op.drop_constraint(op.f("ck_clubs_plan"), "clubs", type_="check")
    op.drop_column("clubs", "plan")
