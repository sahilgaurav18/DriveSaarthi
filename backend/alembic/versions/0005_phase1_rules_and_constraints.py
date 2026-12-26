"""Phase 1 business rules: school settings, instructor gender, enrollment signatures,
trial/extra lessons, late-cancel tracking, and PostgreSQL btree_gist exclusion constraints.

Revision ID: 0005_phase1_rules_and_constraints
Revises: 0004_owner_module_link
Create Date: 2026-12-27
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import context, op
from sqlalchemy import inspect

revision: str = "0005_phase1_rules"
down_revision: str | None = "0004_owner_module_link"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _cols(inspector, table: str) -> set[str]:
    if inspector is None:
        return set()
    return {c["name"] for c in inspector.get_columns(table)}


def _fks(inspector, table: str) -> set[str]:
    if inspector is None:
        return set()
    return {fk["name"] for fk in inspector.get_foreign_keys(table) if fk.get("name")}


def _cks(inspector, table: str) -> set[str]:
    if inspector is None:
        return set()
    return {ck["name"] for ck in inspector.get_check_constraints(table) if ck.get("name")}


def _indexes(inspector, table: str) -> set[str]:
    if inspector is None:
        return set()
    return {ix["name"] for ix in inspector.get_indexes(table) if ix.get("name")}


def upgrade() -> None:
    bind = op.get_bind()
    offline = context.is_offline_mode()
    inspector = None if offline else inspect(bind)
    dialect = bind.dialect.name

    # 1. Configurable school business rules
    school_cols = _cols(inspector, "schools")
    for name, col in (
        ("lesson_open_hour", sa.Column("lesson_open_hour", sa.SmallInteger(), nullable=False, server_default=sa.text("6"))),
        ("lesson_close_hour", sa.Column("lesson_close_hour", sa.SmallInteger(), nullable=False, server_default=sa.text("20"))),
        ("operating_timezone", sa.Column("operating_timezone", sa.String(length=40), nullable=False, server_default=sa.text("'Asia/Kolkata'"))),
        ("late_cancel_hours", sa.Column("late_cancel_hours", sa.SmallInteger(), nullable=False, server_default=sa.text("3"))),
        ("extra_lesson_fee", sa.Column("extra_lesson_fee", sa.Numeric(10, 2), nullable=False, server_default=sa.text("450.00"))),
        ("default_gst_rate", sa.Column("default_gst_rate", sa.Numeric(5, 2), nullable=False, server_default=sa.text("18.00"))),
    ):
        if name not in school_cols:
            op.add_column("schools", col)

    school_cks = _cks(inspector, "schools")
    for full_name, short_name, expr in (
        ("ck_schools_lesson_open_hour_range", "lesson_open_hour_range", "lesson_open_hour >= 0 AND lesson_open_hour <= 23"),
        ("ck_schools_lesson_close_hour_valid", "lesson_close_hour_valid", "lesson_close_hour >= 1 AND lesson_close_hour <= 24 AND lesson_close_hour > lesson_open_hour"),
        ("ck_schools_late_cancel_hours_range", "late_cancel_hours_range", "late_cancel_hours >= 0 AND late_cancel_hours <= 72"),
        ("ck_schools_extra_lesson_fee_non_negative", "extra_lesson_fee_non_negative", "extra_lesson_fee >= 0"),
        ("ck_schools_default_gst_rate_range", "default_gst_rate_range", "default_gst_rate >= 0 AND default_gst_rate <= 28"),
    ):
        if full_name not in school_cks and short_name not in school_cks:
            op.create_check_constraint(short_name, "schools", expr)

    # 2. Instructor gender (for woman-instructor preference matching)
    inst_cols = _cols(inspector, "instructors")
    if "gender" not in inst_cols:
        op.add_column("instructors", sa.Column("gender", sa.String(length=20), nullable=True))
    inst_cks = _cks(inspector, "instructors")
    if "ck_instructors_gender_valid" not in inst_cks and "gender_valid" not in inst_cks:
        op.create_check_constraint(
            "gender_valid",
            "instructors",
            "gender IS NULL OR gender IN ('female', 'male', 'non_binary', 'unspecified')",
        )

    # 3. Enrollment signatures & separate extra/late-cancel lesson counters
    enr_cols = _cols(inspector, "enrollments")
    for name, col in (
        ("lesson_balance_adjusted", sa.Column("lesson_balance_adjusted", sa.Integer(), nullable=False, server_default=sa.text("0"))),
        ("extra_lessons_charged", sa.Column("extra_lessons_charged", sa.Integer(), nullable=False, server_default=sa.text("0"))),
        ("signature_document_path", sa.Column("signature_document_path", sa.String(length=500), nullable=True)),
        ("signed_at", sa.Column("signed_at", sa.DateTime(timezone=True), nullable=True)),
        ("signed_by_name", sa.Column("signed_by_name", sa.String(length=200), nullable=True)),
        ("signed_by_user_id", sa.Column("signed_by_user_id", sa.Uuid(as_uuid=True), nullable=True)),
    ):
        if name not in enr_cols:
            op.add_column("enrollments", col)

    enr_cks = _cks(inspector, "enrollments")
    for full_name, short_name, expr in (
        ("ck_enrollments_lesson_balance_adjusted_non_negative", "lesson_balance_adjusted_non_negative", "lesson_balance_adjusted >= 0"),
        ("ck_enrollments_extra_lessons_charged_non_negative", "extra_lessons_charged_non_negative", "extra_lessons_charged >= 0"),
    ):
        if full_name not in enr_cks and short_name not in enr_cks:
            op.create_check_constraint(short_name, "enrollments", expr)

    enr_fks = _fks(inspector, "enrollments")
    if "fk_enrollments_signed_by_user_id_users" not in enr_fks:
        op.create_foreign_key(
            "fk_enrollments_signed_by_user_id_users",
            "enrollments",
            "users",
            ["signed_by_user_id"],
            ["id"],
            ondelete="SET NULL",
        )

    # 4. Booking rule fields (trial, countdown idempotency, late cancel, extra lesson billing)
    bkg_cols = _cols(inspector, "bookings")
    for name, col in (
        ("is_trial", sa.Column("is_trial", sa.Boolean(), nullable=False, server_default=sa.text("false"))),
        ("counts_toward_course", sa.Column("counts_toward_course", sa.Boolean(), nullable=False, server_default=sa.text("true"))),
        ("is_extra_lesson", sa.Column("is_extra_lesson", sa.Boolean(), nullable=False, server_default=sa.text("false"))),
        ("lesson_counted", sa.Column("lesson_counted", sa.Boolean(), nullable=False, server_default=sa.text("false"))),
        ("late_cancel_charged", sa.Column("late_cancel_charged", sa.Boolean(), nullable=False, server_default=sa.text("false"))),
        ("cancelled_at", sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True)),
        ("preferred_instructor_gender", sa.Column("preferred_instructor_gender", sa.String(length=20), nullable=True)),
        ("extra_invoice_id", sa.Column("extra_invoice_id", sa.Uuid(as_uuid=True), nullable=True)),
    ):
        if name not in bkg_cols:
            op.add_column("bookings", col)

    bkg_cks = _cks(inspector, "bookings")
    if "ck_bookings_preferred_gender_valid" not in bkg_cks and "preferred_gender_valid" not in bkg_cks:
        op.create_check_constraint(
            "preferred_gender_valid",
            "bookings",
            "preferred_instructor_gender IS NULL OR preferred_instructor_gender IN ('female', 'male', 'non_binary', 'unspecified', 'any')",
        )

    bkg_fks = _fks(inspector, "bookings")
    if "fk_bookings_extra_invoice_id_invoices" not in bkg_fks:
        op.create_foreign_key(
            "fk_bookings_extra_invoice_id_invoices",
            "bookings",
            "invoices",
            ["extra_invoice_id"],
            ["id"],
            ondelete="SET NULL",
        )

    bkg_ixs = _indexes(inspector, "bookings")
    if "uq_bookings_extra_invoice_id" not in bkg_ixs:
        op.create_index(
            "uq_bookings_extra_invoice_id",
            "bookings",
            ["extra_invoice_id"],
            unique=True,
            postgresql_where=sa.text("extra_invoice_id IS NOT NULL"),
            sqlite_where=sa.text("extra_invoice_id IS NOT NULL"),
        )

    # 5. PostgreSQL btree_gist exclusion constraints (protects against concurrent double-booking!)
    if dialect == "postgresql":
        op.execute("CREATE EXTENSION IF NOT EXISTS btree_gist")
        op.execute(
            """
            DO $$
            BEGIN
                IF NOT EXISTS (
                    SELECT 1 FROM pg_constraint WHERE conname = 'excl_bookings_no_instructor_overlap'
                ) THEN
                    ALTER TABLE public.bookings
                    ADD CONSTRAINT excl_bookings_no_instructor_overlap
                    EXCLUDE USING gist (
                        school_id WITH =,
                        instructor_id WITH =,
                        tstzrange(scheduled_start, scheduled_end, '[)') WITH &&
                    )
                    WHERE (status IN ('scheduled', 'confirmed', 'in_progress'));
                END IF;

                IF NOT EXISTS (
                    SELECT 1 FROM pg_constraint WHERE conname = 'excl_bookings_no_vehicle_overlap'
                ) THEN
                    ALTER TABLE public.bookings
                    ADD CONSTRAINT excl_bookings_no_vehicle_overlap
                    EXCLUDE USING gist (
                        school_id WITH =,
                        vehicle_id WITH =,
                        tstzrange(scheduled_start, scheduled_end, '[)') WITH &&
                    )
                    WHERE (vehicle_id IS NOT NULL AND status IN ('scheduled', 'confirmed', 'in_progress'));
                END IF;
            END $$
            """
        )


def downgrade() -> None:
    bind = op.get_bind()
    offline = context.is_offline_mode()
    inspector = None if offline else inspect(bind)

    if bind.dialect.name == "postgresql":
        op.execute("ALTER TABLE public.bookings DROP CONSTRAINT IF EXISTS excl_bookings_no_vehicle_overlap")
        op.execute("ALTER TABLE public.bookings DROP CONSTRAINT IF EXISTS excl_bookings_no_instructor_overlap")

    bkg_ixs = _indexes(inspector, "bookings")
    if offline or "uq_bookings_extra_invoice_id" in bkg_ixs:
        op.drop_index("uq_bookings_extra_invoice_id", table_name="bookings")

    bkg_fks = _fks(inspector, "bookings")
    if offline or "fk_bookings_extra_invoice_id_invoices" in bkg_fks:
        op.drop_constraint("fk_bookings_extra_invoice_id_invoices", "bookings", type_="foreignkey")

    bkg_cks = _cks(inspector, "bookings")
    if offline or "ck_bookings_preferred_gender_valid" in bkg_cks or "preferred_gender_valid" in bkg_cks:
        op.drop_constraint("preferred_gender_valid", "bookings", type_="check")

    bkg_cols = _cols(inspector, "bookings")
    for name in (
        "extra_invoice_id",
        "preferred_instructor_gender",
        "cancelled_at",
        "late_cancel_charged",
        "lesson_counted",
        "is_extra_lesson",
        "counts_toward_course",
        "is_trial",
    ):
        if offline or name in bkg_cols:
            op.drop_column("bookings", name)

    enr_fks = _fks(inspector, "enrollments")
    if offline or "fk_enrollments_signed_by_user_id_users" in enr_fks:
        op.drop_constraint("fk_enrollments_signed_by_user_id_users", "enrollments", type_="foreignkey")

    enr_cks = _cks(inspector, "enrollments")
    for full_name, short_name in (
        ("ck_enrollments_extra_lessons_charged_non_negative", "extra_lessons_charged_non_negative"),
        ("ck_enrollments_lesson_balance_adjusted_non_negative", "lesson_balance_adjusted_non_negative"),
    ):
        if offline or full_name in enr_cks or short_name in enr_cks:
            op.drop_constraint(short_name, "enrollments", type_="check")

    enr_cols = _cols(inspector, "enrollments")
    for name in (
        "signed_by_user_id",
        "signed_by_name",
        "signed_at",
        "signature_document_path",
        "extra_lessons_charged",
        "lesson_balance_adjusted",
    ):
        if offline or name in enr_cols:
            op.drop_column("enrollments", name)

    inst_cks = _cks(inspector, "instructors")
    if offline or "ck_instructors_gender_valid" in inst_cks or "gender_valid" in inst_cks:
        op.drop_constraint("gender_valid", "instructors", type_="check")
    inst_cols = _cols(inspector, "instructors")
    if offline or "gender" in inst_cols:
        op.drop_column("instructors", "gender")

    school_cks = _cks(inspector, "schools")
    for full_name, short_name in (
        ("ck_schools_default_gst_rate_range", "default_gst_rate_range"),
        ("ck_schools_extra_lesson_fee_non_negative", "extra_lesson_fee_non_negative"),
        ("ck_schools_late_cancel_hours_range", "late_cancel_hours_range"),
        ("ck_schools_lesson_close_hour_valid", "lesson_close_hour_valid"),
        ("ck_schools_lesson_open_hour_range", "lesson_open_hour_range"),
    ):
        if offline or full_name in school_cks or short_name in school_cks:
            op.drop_constraint(short_name, "schools", type_="check")

    school_cols = _cols(inspector, "schools")
    for name in (
        "default_gst_rate",
        "extra_lesson_fee",
        "late_cancel_hours",
        "operating_timezone",
        "lesson_close_hour",
        "lesson_open_hour",
    ):
        if offline or name in school_cols:
            op.drop_column("schools", name)

