"""Phase 2 tables: enquiries, enquiry_notes, expenses, maintenance_records,
payment_adjustments, student_invitations, plus nullable financial breakdown columns.

Revision ID: 0003_phase2_tables
Revises: 0002_drop_school_cols
Create Date: 2026-12-27
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003_phase2_tables"
down_revision: str | Sequence[str] | None = "0002_drop_school_cols"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    bind = op.get_bind()
    is_pg = bind.dialect.name == "postgresql"

    # 1. enquiries
    op.create_table(
        "enquiries",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("school_id", sa.Uuid(as_uuid=True), sa.ForeignKey("schools.id", ondelete="CASCADE"), nullable=False),
        sa.Column("full_name", sa.String(200), nullable=False),
        sa.Column("phone", sa.String(30), nullable=False),
        sa.Column("email", sa.String(320), nullable=True),
        sa.Column("source", sa.String(60), nullable=False, server_default="Walk-in"),
        sa.Column("interested_course_id", sa.Uuid(as_uuid=True), sa.ForeignKey("courses.id", ondelete="SET NULL"), nullable=True),
        sa.Column("preferred_time", sa.String(80), nullable=True),
        sa.Column("status", sa.String(30), nullable=False, server_default="new"),
        sa.Column("follow_up_date", sa.Date(), nullable=True),
        sa.Column("assigned_staff_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("converted_student_id", sa.Uuid(as_uuid=True), sa.ForeignKey("students.id", ondelete="SET NULL"), nullable=True, unique=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("is_archived", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("status IN ('new', 'contacted', 'follow_up', 'converted', 'lost')", name="ck_enquiries_status_valid"),
    )
    op.create_index("ix_enquiries_school_id", "enquiries", ["school_id"])
    op.create_index("ix_enquiries_phone", "enquiries", ["phone"])
    op.create_index("ix_enquiries_assigned_staff_id", "enquiries", ["assigned_staff_id"])
    op.create_index("ix_enquiries_school_status", "enquiries", ["school_id", "status"])
    op.create_index("ix_enquiries_school_follow_up", "enquiries", ["school_id", "follow_up_date"])
    op.create_index("ix_enquiries_school_archived", "enquiries", ["school_id", "is_archived"])

    # 2. enquiry_notes
    op.create_table(
        "enquiry_notes",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("school_id", sa.Uuid(as_uuid=True), sa.ForeignKey("schools.id", ondelete="CASCADE"), nullable=False),
        sa.Column("enquiry_id", sa.Uuid(as_uuid=True), sa.ForeignKey("enquiries.id", ondelete="CASCADE"), nullable=False),
        sa.Column("author_user_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("note", sa.Text(), nullable=False),
        sa.Column("follow_up_date", sa.Date(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_enquiry_notes_school_id", "enquiry_notes", ["school_id"])
    op.create_index("ix_enquiry_notes_enquiry_id", "enquiry_notes", ["enquiry_id"])
    op.create_index("ix_enquiry_notes_enquiry_created", "enquiry_notes", ["enquiry_id", "created_at"])

    # 3. expenses
    op.create_table(
        "expenses",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("school_id", sa.Uuid(as_uuid=True), sa.ForeignKey("schools.id", ondelete="CASCADE"), nullable=False),
        sa.Column("category", sa.String(40), nullable=False, server_default="other"),
        sa.Column("description", sa.String(300), nullable=False),
        sa.Column("amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("payment_method", sa.String(30), nullable=False, server_default="upi"),
        sa.Column("expense_date", sa.Date(), nullable=False),
        sa.Column("reference_number", sa.String(120), nullable=True),
        sa.Column("receipt_path", sa.String(500), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_by_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("is_archived", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("category IN ('fuel', 'maintenance', 'salary', 'rent', 'insurance', 'utilities', 'marketing', 'rto', 'other')", name="ck_expenses_category_valid"),
        sa.CheckConstraint("payment_method IN ('cash', 'upi', 'card', 'bank_transfer', 'cheque', 'online')", name="ck_expenses_payment_method_valid"),
        sa.CheckConstraint("amount > 0", name="ck_expenses_amount_positive"),
    )
    op.create_index("ix_expenses_school_id", "expenses", ["school_id"])
    op.create_index("ix_expenses_school_date", "expenses", ["school_id", "expense_date"])
    op.create_index("ix_expenses_school_category", "expenses", ["school_id", "category"])
    op.create_index("ix_expenses_school_archived", "expenses", ["school_id", "is_archived"])

    # 4. maintenance_records
    op.create_table(
        "maintenance_records",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("school_id", sa.Uuid(as_uuid=True), sa.ForeignKey("schools.id", ondelete="CASCADE"), nullable=False),
        sa.Column("vehicle_id", sa.Uuid(as_uuid=True), sa.ForeignKey("vehicles.id", ondelete="CASCADE"), nullable=False),
        sa.Column("category", sa.String(40), nullable=False, server_default="service"),
        sa.Column("description", sa.String(300), nullable=False),
        sa.Column("service_date", sa.Date(), nullable=False),
        sa.Column("next_service_date", sa.Date(), nullable=True),
        sa.Column("cost", sa.Numeric(12, 2), nullable=False, server_default="0.00"),
        sa.Column("odometer_km", sa.Integer(), nullable=True),
        sa.Column("provider", sa.String(160), nullable=True),
        sa.Column("status", sa.String(30), nullable=False, server_default="completed"),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_by_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("is_archived", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("category IN ('service', 'repair', 'tyre', 'fuel', 'insurance', 'puc', 'inspection', 'other')", name="ck_maintenance_records_category_valid"),
        sa.CheckConstraint("status IN ('scheduled', 'in_progress', 'completed')", name="ck_maintenance_records_status_valid"),
        sa.CheckConstraint("cost >= 0", name="ck_maintenance_records_cost_non_negative"),
    )
    op.create_index("ix_maintenance_records_school_id", "maintenance_records", ["school_id"])
    op.create_index("ix_maintenance_records_vehicle_id", "maintenance_records", ["vehicle_id"])
    op.create_index("ix_maintenance_school_vehicle", "maintenance_records", ["school_id", "vehicle_id"])
    op.create_index("ix_maintenance_school_next_date", "maintenance_records", ["school_id", "next_service_date"])
    op.create_index("ix_maintenance_school_archived", "maintenance_records", ["school_id", "is_archived"])

    # 5. payment_adjustments
    op.create_table(
        "payment_adjustments",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("school_id", sa.Uuid(as_uuid=True), sa.ForeignKey("schools.id", ondelete="CASCADE"), nullable=False),
        sa.Column("payment_id", sa.Uuid(as_uuid=True), sa.ForeignKey("payments.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("adjustment_type", sa.String(30), nullable=False),
        sa.Column("amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column("reference_number", sa.String(120), nullable=True),
        sa.Column("created_by_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("adjustment_type IN ('refund', 'reversal', 'correction')", name="ck_payment_adjustments_type_valid"),
        sa.CheckConstraint("amount > 0", name="ck_payment_adjustments_amount_positive"),
    )
    op.create_index("ix_payment_adjustments_school_id", "payment_adjustments", ["school_id"])
    op.create_index("ix_payment_adjustments_payment_id", "payment_adjustments", ["payment_id"])
    op.create_index("ix_payment_adjustments_school_payment", "payment_adjustments", ["school_id", "payment_id"])

    # 6. student_invitations
    op.create_table(
        "student_invitations",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("school_id", sa.Uuid(as_uuid=True), sa.ForeignKey("schools.id", ondelete="CASCADE"), nullable=False),
        sa.Column("student_id", sa.Uuid(as_uuid=True), sa.ForeignKey("students.id", ondelete="CASCADE"), nullable=False),
        sa.Column("email", sa.String(320), nullable=False),
        sa.Column("phone", sa.String(30), nullable=True),
        sa.Column("token_hash", sa.String(64), nullable=False, unique=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_student_invitations_school_id", "student_invitations", ["school_id"])
    op.create_index("ix_student_invitations_student_id", "student_invitations", ["student_id"])
    op.create_index("ix_student_invitations_email", "student_invitations", ["email"])
    op.create_index("ix_student_invitations_token_hash", "student_invitations", ["token_hash"], unique=True)
    op.create_index("ix_student_invitations_student", "student_invitations", ["school_id", "student_id"])
    op.create_index("ix_student_invitations_expires", "student_invitations", ["expires_at"])

    # 7. Nullable financial breakdown columns on invoices & payments (preserves historical rows)
    with op.batch_alter_table("invoices") as batch_op:
        batch_op.add_column(sa.Column("gst_rate", sa.Numeric(5, 2), nullable=True))
        batch_op.add_column(sa.Column("cgst_amount", sa.Numeric(12, 2), nullable=True))
        batch_op.add_column(sa.Column("sgst_amount", sa.Numeric(12, 2), nullable=True))
        batch_op.add_column(sa.Column("igst_amount", sa.Numeric(12, 2), nullable=True))
        batch_op.add_column(sa.Column("govt_fee", sa.Numeric(12, 2), nullable=True))
        batch_op.add_column(sa.Column("is_interstate", sa.Boolean(), nullable=True, server_default=sa.text("false")))

    with op.batch_alter_table("payments") as batch_op:
        batch_op.add_column(sa.Column("base_amount", sa.Numeric(12, 2), nullable=True))
        batch_op.add_column(sa.Column("discount_amount", sa.Numeric(12, 2), nullable=True))
        batch_op.add_column(sa.Column("taxable_amount", sa.Numeric(12, 2), nullable=True))
        batch_op.add_column(sa.Column("gst_rate", sa.Numeric(5, 2), nullable=True))
        batch_op.add_column(sa.Column("cgst_amount", sa.Numeric(12, 2), nullable=True))
        batch_op.add_column(sa.Column("sgst_amount", sa.Numeric(12, 2), nullable=True))
        batch_op.add_column(sa.Column("igst_amount", sa.Numeric(12, 2), nullable=True))
        batch_op.add_column(sa.Column("govt_fee", sa.Numeric(12, 2), nullable=True))
        batch_op.add_column(sa.Column("is_interstate", sa.Boolean(), nullable=True, server_default=sa.text("false")))
        batch_op.add_column(sa.Column("verification_status", sa.String(20), nullable=False, server_default="verified"))

    # 8. Enable RLS on all new tables in PostgreSQL (Supabase best practice)
    if is_pg:
        for tbl in (
            "enquiries",
            "enquiry_notes",
            "expenses",
            "maintenance_records",
            "payment_adjustments",
            "student_invitations",
        ):
            op.execute(sa.text(f'ALTER TABLE public."{tbl}" ENABLE ROW LEVEL SECURITY'))


def downgrade() -> None:
    with op.batch_alter_table("payments") as batch_op:
        for col in (
            "verification_status",
            "is_interstate",
            "govt_fee",
            "igst_amount",
            "sgst_amount",
            "cgst_amount",
            "gst_rate",
            "taxable_amount",
            "discount_amount",
            "base_amount",
        ):
            batch_op.drop_column(col)

    with op.batch_alter_table("invoices") as batch_op:
        for col in ("is_interstate", "govt_fee", "igst_amount", "sgst_amount", "cgst_amount", "gst_rate"):
            batch_op.drop_column(col)

    op.drop_table("student_invitations")
    op.drop_table("payment_adjustments")
    op.drop_table("maintenance_records")
    op.drop_table("expenses")
    op.drop_table("enquiry_notes")
    op.drop_table("enquiries")

