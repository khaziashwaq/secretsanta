"""matching"""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "user_blocks",
        sa.Column("blocker_id", sa.Uuid(), nullable=False),
        sa.Column("blocked_id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("blocker_id <> blocked_id", name=op.f("ck_user_blocks_not_self")),
        sa.ForeignKeyConstraint(
            ["blocked_id"], ["users.id"], name=op.f("fk_user_blocks_blocked_id_users"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["blocker_id"], ["users.id"], name=op.f("fk_user_blocks_blocker_id_users"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("blocker_id", "blocked_id", name=op.f("pk_user_blocks")),
    )
    op.create_index(op.f("ix_user_blocks_blocked_id"), "user_blocks", ["blocked_id"], unique=False)
    op.create_table(
        "wishlists",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("avoid", sa.Text(), server_default="", nullable=False),
        sa.Column("note", sa.Text(), server_default="", nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("fk_wishlists_user_id_users"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("user_id", name=op.f("pk_wishlists")),
    )
    op.create_table(
        "match_runs",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("exchange_id", sa.Uuid(), nullable=False),
        sa.Column("kind", sa.Text(), nullable=False),
        sa.Column("status", sa.Text(), nullable=False),
        sa.Column("triggered_by", sa.Uuid(), nullable=True),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "kind <> 'admin_rematch' OR (triggered_by IS NOT NULL AND reason IS NOT NULL)",
            name=op.f("ck_match_runs_accountable"),
        ),
        sa.CheckConstraint("kind IN ('initial','repair','admin_rematch')", name=op.f("ck_match_runs_kind")),
        sa.CheckConstraint("status IN ('succeeded','failed')", name=op.f("ck_match_runs_status")),
        sa.ForeignKeyConstraint(
            ["exchange_id"], ["exchanges.id"], name=op.f("fk_match_runs_exchange_id_exchanges")
        ),
        sa.ForeignKeyConstraint(
            ["triggered_by"], ["users.id"], name=op.f("fk_match_runs_triggered_by_users")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_match_runs")),
    )
    op.create_index(op.f("ix_match_runs_exchange_id"), "match_runs", ["exchange_id"], unique=False)
    op.create_index(op.f("ix_match_runs_triggered_by"), "match_runs", ["triggered_by"], unique=False)
    op.create_index(
        "uq_match_runs_one_initial",
        "match_runs",
        ["exchange_id"],
        unique=True,
        postgresql_where=sa.text("kind = 'initial' AND status = 'succeeded'"),
    )
    op.create_table(
        "notifications",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("exchange_id", sa.Uuid(), nullable=False),
        sa.Column("kind", sa.Text(), nullable=False),
        sa.Column("dedupe_key", sa.Text(), nullable=False),
        sa.Column("email_status", sa.Text(), server_default="pending", nullable=False),
        sa.Column("attempts", sa.SmallInteger(), server_default=sa.text("0"), nullable=False),
        sa.Column(
            "next_attempt_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("clock_timestamp()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "email_status IN ('pending','sent','skipped','failed')",
            name=op.f("ck_notifications_email_status"),
        ),
        sa.ForeignKeyConstraint(
            ["exchange_id"], ["exchanges.id"], name=op.f("fk_notifications_exchange_id_exchanges")
        ),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("fk_notifications_user_id_users"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_notifications")),
        sa.UniqueConstraint("dedupe_key", name=op.f("uq_notifications_dedupe_key")),
    )
    op.create_index(
        "ix_notifications_due",
        "notifications",
        ["next_attempt_at"],
        unique=False,
        postgresql_where=sa.text("email_status = 'pending'"),
    )
    op.create_index(op.f("ix_notifications_exchange_id"), "notifications", ["exchange_id"], unique=False)
    op.create_index(
        "ix_notifications_user_id_created_at", "notifications", ["user_id", "created_at"], unique=False
    )
    op.create_table(
        "wishlist_items",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("position", sa.SmallInteger(), nullable=False),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("url", sa.Text(), nullable=True),
        sa.Column("note", sa.Text(), server_default="", nullable=False),
        sa.CheckConstraint("url ~ '^https://'", name=op.f("ck_wishlist_items_url")),
        sa.CheckConstraint("char_length(title) BETWEEN 1 AND 120", name=op.f("ck_wishlist_items_title")),
        sa.CheckConstraint("position BETWEEN 1 AND 5", name=op.f("ck_wishlist_items_position")),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["wishlists.user_id"],
            name=op.f("fk_wishlist_items_user_id_wishlists"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("user_id", "position", name=op.f("pk_wishlist_items")),
    )
    op.create_table(
        "assignments",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("exchange_id", sa.Uuid(), nullable=False),
        sa.Column("match_run_id", sa.Uuid(), nullable=False),
        sa.Column("santa_id", sa.Uuid(), nullable=False),
        sa.Column("recipient_id", sa.Uuid(), nullable=False),
        sa.Column("status", sa.Text(), server_default="active", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("opened_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("(status = 'active') = (ended_at IS NULL)", name=op.f("ck_assignments_ended")),
        sa.CheckConstraint("status IN ('active','superseded')", name=op.f("ck_assignments_status")),
        sa.CheckConstraint("santa_id <> recipient_id", name=op.f("ck_assignments_not_self")),
        sa.ForeignKeyConstraint(
            ["match_run_id"], ["match_runs.id"], name=op.f("fk_assignments_match_run_id_match_runs")
        ),
        sa.ForeignKeyConstraint(
            ["recipient_id", "exchange_id"],
            ["exchange_members.id", "exchange_members.exchange_id"],
            name=op.f("fk_assignments_recipient_id_exchange_members"),
        ),
        sa.ForeignKeyConstraint(
            ["santa_id", "exchange_id"],
            ["exchange_members.id", "exchange_members.exchange_id"],
            name=op.f("fk_assignments_santa_id_exchange_members"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_assignments")),
    )
    op.create_index("ix_assignments_exchange_id", "assignments", ["exchange_id"], unique=False)
    op.create_index(op.f("ix_assignments_match_run_id"), "assignments", ["match_run_id"], unique=False)
    op.create_index(
        "ix_assignments_recipient_id_exchange_id",
        "assignments",
        ["recipient_id", "exchange_id"],
        unique=False,
    )
    op.create_index(
        "ix_assignments_santa_id_exchange_id", "assignments", ["santa_id", "exchange_id"], unique=False
    )
    op.create_index(
        "uq_assignments_gives_once",
        "assignments",
        ["santa_id"],
        unique=True,
        postgresql_where=sa.text("status = 'active'"),
    )
    op.create_index(
        "uq_assignments_receives_once",
        "assignments",
        ["recipient_id"],
        unique=True,
        postgresql_where=sa.text("status = 'active'"),
    )
    op.create_table(
        "delivery_addresses",
        sa.Column("member_id", sa.Uuid(), nullable=False),
        sa.Column("key_version", sa.SmallInteger(), nullable=False),
        sa.Column("ciphertext", sa.LargeBinary(), nullable=False),
        sa.Column("nonce", sa.LargeBinary(), nullable=False),
        sa.Column("pin_code", sa.Text(), nullable=False),
        sa.Column("city", sa.Text(), nullable=False),
        sa.Column("state_code", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("octet_length(nonce) = 12", name=op.f("ck_delivery_addresses_nonce")),
        sa.ForeignKeyConstraint(
            ["member_id"],
            ["exchange_members.id"],
            name=op.f("fk_delivery_addresses_member_id_exchange_members"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("member_id", name=op.f("pk_delivery_addresses")),
    )
    op.add_column("exchange_members", sa.Column("withdrawal_reason", sa.Text(), nullable=True))
    op.create_check_constraint(
        op.f("ck_exchange_members_withdrawal"),
        "exchange_members",
        "(status = 'withdrawn') = (withdrawal_reason IS NOT NULL)",
    )
    op.drop_constraint(op.f("ck_exchanges_cancel_reason"), "exchanges")
    op.create_check_constraint(
        op.f("ck_exchanges_cancel_reason"),
        "exchanges",
        "cancel_reason IN ('too_few_people','creator','no_match')",
    )


def downgrade() -> None:
    op.drop_constraint(op.f("ck_exchanges_cancel_reason"), "exchanges")
    # Fails, on purpose, if an exchange was cancelled for the new reason.
    op.create_check_constraint(
        op.f("ck_exchanges_cancel_reason"), "exchanges", "cancel_reason IN ('too_few_people','creator')"
    )
    op.drop_constraint(op.f("ck_exchange_members_withdrawal"), "exchange_members")
    op.drop_column("exchange_members", "withdrawal_reason")
    op.drop_table("delivery_addresses")
    op.drop_index(
        "uq_assignments_receives_once",
        table_name="assignments",
        postgresql_where=sa.text("status = 'active'"),
    )
    op.drop_index(
        "uq_assignments_gives_once", table_name="assignments", postgresql_where=sa.text("status = 'active'")
    )
    op.drop_index("ix_assignments_santa_id_exchange_id", table_name="assignments")
    op.drop_index("ix_assignments_recipient_id_exchange_id", table_name="assignments")
    op.drop_index(op.f("ix_assignments_match_run_id"), table_name="assignments")
    op.drop_index("ix_assignments_exchange_id", table_name="assignments")
    op.drop_table("assignments")
    op.drop_table("wishlist_items")
    op.drop_index("ix_notifications_user_id_created_at", table_name="notifications")
    op.drop_index(op.f("ix_notifications_exchange_id"), table_name="notifications")
    op.drop_index(
        "ix_notifications_due",
        table_name="notifications",
        postgresql_where=sa.text("email_status = 'pending'"),
    )
    op.drop_table("notifications")
    op.drop_index(
        "uq_match_runs_one_initial",
        table_name="match_runs",
        postgresql_where=sa.text("kind = 'initial' AND status = 'succeeded'"),
    )
    op.drop_index(op.f("ix_match_runs_triggered_by"), table_name="match_runs")
    op.drop_index(op.f("ix_match_runs_exchange_id"), table_name="match_runs")
    op.drop_table("match_runs")
    op.drop_table("wishlists")
    op.drop_index(op.f("ix_user_blocks_blocked_id"), table_name="user_blocks")
    op.drop_table("user_blocks")
