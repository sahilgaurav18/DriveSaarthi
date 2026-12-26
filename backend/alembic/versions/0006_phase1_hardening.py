"""Phase 1 pre-deployment hardening: payment idempotency keys & same-student exclusion constraint.

Revision ID: 0006_phase1_hardening
Revises: 0005_phase1_rules_and_constraints
Create Date: 2026-12-27
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import context, op
from sqlalchemy import inspect

revision: str = "0006_phase1_hardening"
down_revision: str | None = "0005_phase1_rules"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _cols(inspector, table: str) -> set[str]:
    if inspector is None:
        return set()
    return {c["name"] for c in inspector.get_columns(table)}


def _uqs(inspector, table: str) -> set[str]:
    if inspector is None:
        return set()
    return {uq["name"] for uq in inspector.get_unique_constraints(table) if uq.get("name")}


def upgrade() -> None:
    bind = op.get_bind()
    offline = context.is_offline_mode()
    inspector = None if offline else inspect(bind)

    # 1. Tenant-scoped payment idempotency columns + unique constraint
    pay_cols = _cols(inspector, "payments")
    if "idempotency_key" not in pay_cols:
        op.add_column("payments", sa.Column("idempotency_key", sa.String(length=128), nullable=True))
    if "request_fingerprint" not in pay_cols:
        op.add_column("payments", sa.Column("request_fingerprint", sa.String(length=64), nullable=True))

    pay_uqs = _uqs(inspector, "payments")
    if "uq_payments_school_idempotency_key" not in pay_uqs:
        op.create_unique_constraint(
            "uq_payments_school_idempotency_key",
            "payments",
            ["school_id", "idempotency_key"],
        )

    # 2. PostgreSQL same-student overlapping booking exclusion constraint (active statuses only).
    #    bookings.student_id is a direct NOT NULL FK to students.id; half-open '[)' allows adjacent slots.
    if bind.dialect.name == "postgresql":
        op.execute("CREATE EXTENSION IF NOT EXISTS btree_gist")
        op.execute(
            """
            DO $$
            BEGIN
                IF NOT EXISTS (
                    SELECT 1 FROM pg_constraint WHERE conname = 'excl_bookings_no_student_overlap'
                ) THEN
                    ALTER TABLE public.bookings
                    ADD CONSTRAINT excl_bookings_no_student_overlap
                    EXCLUDE USING gist (
                        school_id WITH =,
                        student_id WITH =,
                        tstzrange(scheduled_start, scheduled_end, '[)') WITH &&
                    )
                    WHERE (status IN ('scheduled', 'confirmed', 'in_progress'));
                END IF;
            END $$
            """
        )


def downgrade() -> None:
    bind = op.get_bind()
    offline = context.is_offline_mode()
    inspector = None if offline else inspect(bind)

    if bind.dialect.name == "postgresql":
        op.execute("ALTER TABLE public.bookings DROP CONSTRAINT IF EXISTS excl_bookings_no_student_overlap")

    pay_uqs = _uqs(inspector, "payments")
    if offline or "uq_payments_school_idempotency_key" in pay_uqs:
        op.drop_constraint("uq_payments_school_idempotency_key", "payments", type_="unique")

    pay_cols = _cols(inspector, "payments")
    if offline or "request_fingerprint" in pay_cols:
        op.drop_column("payments", "request_fingerprint")
    if offline or "idempotency_key" in pay_cols:
        op.drop_column("payments", "idempotency_key")
