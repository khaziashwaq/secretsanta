"""sending"""

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def _choices(table: str, column: str, values: str) -> None:
    name = op.f(f"ck_{table}_{column}")
    op.drop_constraint(name, table)
    op.create_check_constraint(name, table, f"{column} IN ({values})")


def upgrade() -> None:
    op.create_table(
        "audit_logs",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("actor_id", sa.Uuid(), nullable=False),
        sa.Column("action", sa.Text(), nullable=False),
        sa.Column("subject_id", sa.Uuid(), nullable=False),
        sa.Column("reason", sa.Text(), server_default="", nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("clock_timestamp()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["actor_id"], ["users.id"], name=op.f("fk_audit_logs_actor_id_users")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_audit_logs")),
    )
    op.create_index(op.f("ix_audit_logs_actor_id"), "audit_logs", ["actor_id"], unique=False)
    op.create_index("ix_audit_logs_created_at", "audit_logs", ["created_at"], unique=False)
    op.create_table(
        "reports",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("reporter_id", sa.Uuid(), nullable=False),
        sa.Column("subject_user_id", sa.Uuid(), nullable=True),
        sa.Column("exchange_id", sa.Uuid(), nullable=True),
        sa.Column("details", sa.Text(), nullable=False),
        sa.Column("resolution", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("(resolved_at IS NULL) = (resolution IS NULL)", name=op.f("ck_reports_resolved")),
        sa.CheckConstraint(
            "num_nonnulls(subject_user_id, exchange_id) = 1", name=op.f("ck_reports_one_subject")
        ),
        sa.ForeignKeyConstraint(
            ["exchange_id"], ["exchanges.id"], name=op.f("fk_reports_exchange_id_exchanges")
        ),
        sa.ForeignKeyConstraint(["reporter_id"], ["users.id"], name=op.f("fk_reports_reporter_id_users")),
        sa.ForeignKeyConstraint(
            ["subject_user_id"], ["users.id"], name=op.f("fk_reports_subject_user_id_users")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_reports")),
    )
    op.create_index(op.f("ix_reports_exchange_id"), "reports", ["exchange_id"], unique=False)
    op.create_index(
        "ix_reports_open",
        "reports",
        ["created_at"],
        unique=False,
        postgresql_where=sa.text("resolved_at IS NULL"),
    )
    op.create_index(op.f("ix_reports_reporter_id"), "reports", ["reporter_id"], unique=False)
    op.create_index(op.f("ix_reports_subject_user_id"), "reports", ["subject_user_id"], unique=False)
    op.create_table(
        "problems",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("member_id", sa.Uuid(), nullable=False),
        sa.Column("kind", sa.Text(), nullable=False),
        sa.Column("details", sa.Text(), server_default="", nullable=False),
        sa.Column("resolution", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "kind IN ('missing','damaged','unsafe','no_santa')", name=op.f("ck_problems_kind")
        ),
        sa.CheckConstraint("(resolved_at IS NULL) = (resolution IS NULL)", name=op.f("ck_problems_resolved")),
        sa.ForeignKeyConstraint(
            ["member_id"], ["exchange_members.id"], name=op.f("fk_problems_member_id_exchange_members")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_problems")),
    )
    op.create_index("ix_problems_member_id", "problems", ["member_id"], unique=False)
    op.create_index(
        "uq_problems_one_open",
        "problems",
        ["member_id"],
        unique=True,
        postgresql_where=sa.text("resolved_at IS NULL"),
    )
    op.create_table(
        "shipments",
        sa.Column("assignment_id", sa.Uuid(), nullable=False),
        sa.Column("carrier", sa.Text(), nullable=False),
        sa.Column("tracking_number", sa.Text(), nullable=True),
        sa.Column("sent_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("received_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("thank_you", sa.Text(), server_default="", nullable=False),
        sa.CheckConstraint(
            "carrier IN ('india_post','dtdc','delhivery','blue_dart','other')",
            name=op.f("ck_shipments_carrier"),
        ),
        sa.ForeignKeyConstraint(
            ["assignment_id"], ["assignments.id"], name=op.f("fk_shipments_assignment_id_assignments")
        ),
        sa.PrimaryKeyConstraint("assignment_id", name=op.f("pk_shipments")),
    )
    op.add_column("assignments", sa.Column("kind", sa.Text(), server_default="primary", nullable=False))
    op.add_column(
        "exchange_members",
        sa.Column("backup_volunteer", sa.Boolean(), server_default=sa.text("false"), nullable=False),
    )
    op.create_check_constraint(op.f("ck_assignments_kind"), "assignments", "kind IN ('primary','backup')")
    _choices("assignments", "status", "'active','superseded','defaulted','lost'")
    _choices("match_runs", "kind", "'initial','repair','admin_rematch','backup'")
    _choices("exchanges", "cancel_reason", "'too_few_people','creator','no_match','admin'")
    op.drop_index("uq_assignments_gives_once", table_name="assignments")
    active = sa.text("status = 'active'")
    op.create_index(
        "uq_assignments_gives_once", "assignments", ["santa_id", "kind"], unique=True, postgresql_where=active
    )


def downgrade() -> None:
    op.drop_index("uq_assignments_gives_once", table_name="assignments")
    active = sa.text("status = 'active'")
    op.create_index(
        "uq_assignments_gives_once", "assignments", ["santa_id"], unique=True, postgresql_where=active
    )
    _choices("exchanges", "cancel_reason", "'too_few_people','creator','no_match'")
    _choices("match_runs", "kind", "'initial','repair','admin_rematch'")
    _choices("assignments", "status", "'active','superseded'")
    op.drop_constraint(op.f("ck_assignments_kind"), "assignments")
    op.drop_column("exchange_members", "backup_volunteer")
    op.drop_column("assignments", "kind")
    op.drop_table("shipments")
    op.drop_index(
        "uq_problems_one_open", table_name="problems", postgresql_where=sa.text("resolved_at IS NULL")
    )
    op.drop_index("ix_problems_member_id", table_name="problems")
    op.drop_table("problems")
    op.drop_index(op.f("ix_reports_subject_user_id"), table_name="reports")
    op.drop_index(op.f("ix_reports_reporter_id"), table_name="reports")
    op.drop_index("ix_reports_open", table_name="reports", postgresql_where=sa.text("resolved_at IS NULL"))
    op.drop_index(op.f("ix_reports_exchange_id"), table_name="reports")
    op.drop_table("reports")
    op.drop_index("ix_audit_logs_created_at", table_name="audit_logs")
    op.drop_index(op.f("ix_audit_logs_actor_id"), table_name="audit_logs")
    op.drop_table("audit_logs")
