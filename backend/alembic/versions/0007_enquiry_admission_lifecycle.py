"""Additive enquiry ownership and admission lifecycle fields.

Revision ID: 0007_enquiry_admission_lifecycle
Revises: 0006_phase1_hardening
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy import inspect, text

revision: str = "0007_enquiry_admission_lifecycle"
down_revision: str | None = "0006_phase1_hardening"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    inspector = inspect(op.get_bind())

    user_columns = {column["name"] for column in inspector.get_columns("users")}
    if "registration_role" not in user_columns:
        op.add_column("users", sa.Column("registration_role", sa.String(30), nullable=True))

    enquiry_columns = {column["name"] for column in inspector.get_columns("enquiries")}
    with op.batch_alter_table("enquiries") as batch:
        if "user_id" not in enquiry_columns:
            batch.add_column(sa.Column("user_id", sa.Uuid(), nullable=True))
            batch.create_foreign_key(
                "fk_enquiries_user_id_users",
                "users",
                ["user_id"],
                ["id"],
                ondelete="SET NULL",
            )
        if "owner_approval_status" not in enquiry_columns:
            batch.add_column(sa.Column("owner_approval_status", sa.String(20), nullable=True))
        if "owner_approval_reason" not in enquiry_columns:
            batch.add_column(sa.Column("owner_approval_reason", sa.Text(), nullable=True))
        if "subject" not in enquiry_columns:
            batch.add_column(sa.Column("subject", sa.String(200), nullable=True))
    check_names = {
        check.get("name")
        for check in inspector.get_check_constraints("enquiries")
    }
    if "status_valid" in check_names:
        with op.batch_alter_table("enquiries") as batch:
            batch.drop_constraint("status_valid", type_="check")
    with op.batch_alter_table("enquiries") as batch:
        batch.create_check_constraint(
            "status_valid",
            "status IN ('new', 'contacted', 'follow_up', 'admission_interested', 'converted', 'lost')",
        )
        batch.create_check_constraint(
            "owner_approval_status_valid",
            "owner_approval_status IS NULL OR owner_approval_status IN ('pending', 'approved', 'rejected')",
        )

    op.create_index("ix_enquiries_user_id", "enquiries", ["user_id"], unique=False)

    note_columns = {column["name"] for column in inspector.get_columns("enquiry_notes")}
    if "is_internal" not in note_columns:
        op.add_column(
            "enquiry_notes",
            sa.Column("is_internal", sa.Boolean(), server_default=sa.true(), nullable=False),
        )
    op.execute(
        "UPDATE enquiry_notes SET is_internal = false "
        "WHERE author_user_id IS NULL OR enquiry_id IN "
        "(SELECT id FROM enquiries WHERE source = 'student_portal')"
    )

    student_columns = {column["name"] for column in inspector.get_columns("students")}
    with op.batch_alter_table("students") as batch:
        if "admission_status" not in student_columns:
            batch.add_column(sa.Column("admission_status", sa.String(30), nullable=True))
        if "batch_name" not in student_columns:
            batch.add_column(sa.Column("batch_name", sa.String(120), nullable=True))
        if "section" not in student_columns:
            batch.add_column(sa.Column("section", sa.String(80), nullable=True))
    op.execute(
        """
        UPDATE students
        SET admission_status = CASE
            WHEN status = 'inquiry' THEN 'admission_processing'
            WHEN status = 'on_hold' THEN 'documents_pending'
            ELSE 'admitted'
        END
        WHERE admission_status IS NULL
        """
    )
    with op.batch_alter_table("students") as batch:
        batch.alter_column(
            "admission_status",
            existing_type=sa.String(30),
            nullable=False,
            server_default="admission_processing",
        )
        batch.create_check_constraint(
            "admission_status_valid",
            "admission_status IN ('admission_processing', 'documents_pending', 'payment_pending', 'admitted', 'rejected', 'cancelled')",
        )

    duplicate_student_user = op.get_bind().execute(
        text(
            "SELECT school_id, user_id FROM students "
            "WHERE user_id IS NOT NULL GROUP BY school_id, user_id "
            "HAVING COUNT(*) > 1 LIMIT 1"
        )
    ).first()
    if duplicate_student_user is not None:
        raise RuntimeError(
            "Cannot add unique student-account linking: duplicate user_id records exist "
            "within a school. Resolve these records without deleting student data, then retry."
        )
    op.create_index(
        "uq_students_school_user",
        "students",
        ["school_id", "user_id"],
        unique=True,
        postgresql_where=sa.text("user_id IS NOT NULL"),
        sqlite_where=sa.text("user_id IS NOT NULL"),
    )

    op.create_table(
        "student_admission_events",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("school_id", sa.Uuid(), nullable=False),
        sa.Column("student_id", sa.Uuid(), nullable=False),
        sa.Column("actor_user_id", sa.Uuid(), nullable=True),
        sa.Column("from_status", sa.String(30), nullable=False),
        sa.Column("to_status", sa.String(30), nullable=False),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["school_id"], ["schools.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["student_id"], ["students.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["actor_user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_student_admission_events_student_id",
        "student_admission_events",
        ["student_id"],
        unique=False,
    )
    op.create_index(
        "ix_student_admission_events_student_created",
        "student_admission_events",
        ["student_id", "created_at"],
        unique=False,
    )
    op.create_index(
        "ix_student_admission_events_school_id",
        "student_admission_events",
        ["school_id"],
        unique=False,
    )


def downgrade() -> None:
    has_new_status = op.get_bind().execute(
        text("SELECT 1 FROM enquiries WHERE status = 'admission_interested' LIMIT 1")
    ).first()
    if has_new_status is not None:
        raise RuntimeError(
            "Cannot downgrade while enquiries use admission_interested; migrate those statuses first."
        )
    op.drop_index(
        "ix_student_admission_events_student_created",
        table_name="student_admission_events",
    )
    op.drop_index("ix_student_admission_events_school_id", table_name="student_admission_events")
    op.drop_index("ix_student_admission_events_student_id", table_name="student_admission_events")
    op.drop_table("student_admission_events")
    op.drop_index("uq_students_school_user", table_name="students")
    op.drop_index("ix_enquiries_user_id", table_name="enquiries")
    with op.batch_alter_table("students") as batch:
        batch.drop_constraint("admission_status_valid", type_="check")
        batch.drop_column("section")
        batch.drop_column("batch_name")
        batch.drop_column("admission_status")
    op.drop_column("enquiry_notes", "is_internal")
    with op.batch_alter_table("enquiries") as batch:
        batch.drop_constraint("owner_approval_status_valid", type_="check")
    with op.batch_alter_table("enquiries") as batch:
        batch.drop_constraint("status_valid", type_="check")
        batch.create_check_constraint(
            "status_valid",
            "status IN ('new', 'contacted', 'follow_up', 'converted', 'lost')",
        )
        batch.drop_column("owner_approval_reason")
        batch.drop_column("owner_approval_status")
        batch.drop_column("subject")
        batch.drop_constraint("fk_enquiries_user_id_users", type_="foreignkey")
        batch.drop_column("user_id")
    op.drop_column("users", "registration_role")
