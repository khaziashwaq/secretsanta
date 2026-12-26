"""boxes"""

import sqlalchemy as sa
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None

THEMES = "'anything','under_50','childhood','smells_good','one_street','snacks','handmade','festive'"
OLD_THEMES = "'anything','books','coffee_tea','stationery','snacks','plants','handmade','festive'"


def upgrade() -> None:
    op.create_table(
        "boxes",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("member_id", sa.Uuid(), nullable=False),
        sa.Column("photo", sa.LargeBinary(), nullable=True),
        sa.Column("city", sa.Text(), nullable=False),
        sa.Column("state_code", sa.Text(), nullable=False),
        sa.Column("clue", sa.Text(), server_default="", nullable=False),
        sa.Column("is_public", sa.Boolean(), nullable=False),
        sa.Column("review", sa.Text(), server_default="pending", nullable=False),
        sa.Column("guesses", sa.Integer(), server_default="0", nullable=False),
        sa.Column("right_guesses", sa.Integer(), server_default="0", nullable=False),
        sa.Column("packed_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("review IN ('pending','approved','declined')", name=op.f("ck_boxes_review")),
        sa.CheckConstraint("right_guesses BETWEEN 0 AND guesses", name=op.f("ck_boxes_guesses")),
        sa.CheckConstraint("char_length(city) BETWEEN 2 AND 60", name=op.f("ck_boxes_city")),
        sa.CheckConstraint("char_length(clue) <= 200", name=op.f("ck_boxes_clue")),
        sa.ForeignKeyConstraint(
            ["member_id"], ["exchange_members.id"], name=op.f("fk_boxes_member_id_exchange_members")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_boxes")),
        sa.UniqueConstraint("member_id", name=op.f("uq_boxes_member_id")),
    )
    op.create_index(
        "ix_boxes_pending", "boxes", ["packed_at"], postgresql_where=sa.text("review = 'pending'")
    )
    op.add_column("users", sa.Column("forgiven_at", sa.DateTime(timezone=True), nullable=True))
    # Themes changed with the product, and the API refuses ones it doesn't know.
    op.execute(f"UPDATE exchanges SET theme = 'anything' WHERE theme NOT IN ({THEMES})")  # noqa: S608


def downgrade() -> None:
    op.execute(f"UPDATE exchanges SET theme = 'anything' WHERE theme NOT IN ({OLD_THEMES})")  # noqa: S608
    op.drop_column("users", "forgiven_at")
    op.drop_table("boxes")
