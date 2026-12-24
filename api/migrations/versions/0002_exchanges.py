"""exchanges"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "exchanges",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("creator_id", sa.Uuid(), nullable=False),
        sa.Column("creation_key", sa.Uuid(), nullable=False),
        sa.Column("slug", sa.Text(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), server_default="", nullable=False),
        sa.Column("theme", sa.Text(), nullable=False),
        sa.Column("cover_key", sa.Text(), nullable=False),
        sa.Column("visibility", sa.Text(), nullable=False),
        sa.Column("invite_version", sa.Integer(), server_default=sa.text("1"), nullable=False),
        sa.Column("allowed_states", postgresql.ARRAY(sa.Text()), nullable=True),
        sa.Column("min_participants", sa.Integer(), nullable=False),
        sa.Column("max_participants", sa.Integer(), nullable=False),
        sa.Column("status", sa.Text(), server_default="open", nullable=False),
        sa.Column("cancel_reason", sa.Text(), nullable=True),
        sa.Column("winning_amount_paise", sa.BigInteger(), nullable=True),
        sa.Column("join_deadline", sa.DateTime(timezone=True), nullable=False),
        sa.Column("voting_deadline", sa.DateTime(timezone=True), nullable=False),
        sa.Column("matching_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("dispatch_deadline", sa.DateTime(timezone=True), nullable=False),
        sa.Column("delivery_deadline", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "(status = 'cancelled') = (cancel_reason IS NOT NULL)",
            name=op.f("ck_exchanges_cancelled_has_reason"),
        ),
        sa.CheckConstraint(
            "cancel_reason IN ('too_few_people','creator')", name=op.f("ck_exchanges_cancel_reason")
        ),
        sa.CheckConstraint(
            "join_deadline <= voting_deadline AND voting_deadline + interval '24 hours' <= matching_at AND matching_at < dispatch_deadline AND dispatch_deadline < delivery_deadline",
            name=op.f("ck_exchanges_dates"),
        ),
        sa.CheckConstraint(
            "status IN ('open','voting','cancelled') OR winning_amount_paise IS NOT NULL",
            name=op.f("ck_exchanges_decided"),
        ),
        sa.CheckConstraint(
            "status IN ('open','voting','review','matched','completed','cancelled')",
            name=op.f("ck_exchanges_status"),
        ),
        sa.CheckConstraint("visibility IN ('public','private')", name=op.f("ck_exchanges_visibility")),
        sa.CheckConstraint("cardinality(allowed_states) > 0", name=op.f("ck_exchanges_allowed_states")),
        sa.CheckConstraint("char_length(name) BETWEEN 3 AND 80", name=op.f("ck_exchanges_name")),
        sa.CheckConstraint(
            "min_participants >= 3 AND min_participants <= max_participants AND max_participants <= 500",
            name=op.f("ck_exchanges_participants"),
        ),
        sa.ForeignKeyConstraint(["creator_id"], ["users.id"], name=op.f("fk_exchanges_creator_id_users")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_exchanges")),
        sa.UniqueConstraint("creator_id", "creation_key", name=op.f("uq_exchanges_creator_id_creation_key")),
        sa.UniqueConstraint("slug", name=op.f("uq_exchanges_slug")),
    )
    op.create_index(
        "ix_exchanges_discovery",
        "exchanges",
        ["join_deadline", "id"],
        unique=False,
        postgresql_where=sa.text("visibility = 'public' AND status = 'open'"),
    )
    op.create_index("ix_exchanges_status", "exchanges", ["status"], unique=False)
    op.create_table(
        "budget_options",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("exchange_id", sa.Uuid(), nullable=False),
        sa.Column("amount_paise", sa.BigInteger(), nullable=False),
        sa.CheckConstraint(
            "amount_paise BETWEEN 10000 AND 1000000 AND mod(amount_paise, 100) = 0",
            name=op.f("ck_budget_options_amount_paise"),
        ),
        sa.ForeignKeyConstraint(
            ["exchange_id"],
            ["exchanges.id"],
            name=op.f("fk_budget_options_exchange_id_exchanges"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_budget_options")),
        sa.UniqueConstraint(
            "exchange_id", "amount_paise", name=op.f("uq_budget_options_exchange_id_amount_paise")
        ),
        sa.UniqueConstraint("id", "exchange_id", name=op.f("uq_budget_options_id_exchange_id")),
    )
    op.create_table(
        "exchange_members",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("exchange_id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("status", sa.Text(), server_default="active", nullable=False),
        sa.Column("max_total_paise", sa.BigInteger(), nullable=True),
        sa.Column("joined_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "(status = 'active') = (ended_at IS NULL)", name=op.f("ck_exchange_members_ended")
        ),
        sa.CheckConstraint(
            "status IN ('active','left','withdrawn','removed')", name=op.f("ck_exchange_members_status")
        ),
        sa.CheckConstraint("max_total_paise > 0", name=op.f("ck_exchange_members_max_total")),
        sa.ForeignKeyConstraint(
            ["exchange_id"], ["exchanges.id"], name=op.f("fk_exchange_members_exchange_id_exchanges")
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_exchange_members_user_id_users")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_exchange_members")),
        sa.UniqueConstraint("exchange_id", "user_id", name=op.f("uq_exchange_members_exchange_id_user_id")),
        sa.UniqueConstraint("id", "exchange_id", name=op.f("uq_exchange_members_id_exchange_id")),
    )
    op.create_index(op.f("ix_exchange_members_user_id"), "exchange_members", ["user_id"], unique=False)
    op.create_table(
        "budget_votes",
        sa.Column("member_id", sa.Uuid(), nullable=False),
        sa.Column("exchange_id", sa.Uuid(), nullable=False),
        sa.Column("option_id", sa.Uuid(), nullable=False),
        sa.Column("voted_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["member_id", "exchange_id"],
            ["exchange_members.id", "exchange_members.exchange_id"],
            name=op.f("fk_budget_votes_member_id_exchange_members"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["option_id", "exchange_id"],
            ["budget_options.id", "budget_options.exchange_id"],
            name=op.f("fk_budget_votes_option_id_budget_options"),
        ),
        sa.PrimaryKeyConstraint("member_id", name=op.f("pk_budget_votes")),
    )
    op.create_index(
        "ix_budget_votes_option_id_exchange_id", "budget_votes", ["option_id", "exchange_id"], unique=False
    )


def downgrade() -> None:
    op.drop_index("ix_budget_votes_option_id_exchange_id", table_name="budget_votes")
    op.drop_table("budget_votes")
    op.drop_index(op.f("ix_exchange_members_user_id"), table_name="exchange_members")
    op.drop_table("exchange_members")
    op.drop_table("budget_options")
    op.drop_index("ix_exchanges_status", table_name="exchanges")
    op.drop_index(
        "ix_exchanges_discovery",
        table_name="exchanges",
        postgresql_where=sa.text("visibility = 'public' AND status = 'open'"),
    )
    op.drop_table("exchanges")
