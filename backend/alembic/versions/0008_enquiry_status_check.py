"""Remove the legacy restrictive enquiry status check left by revision 0007.

Revision ID: 0008_enquiry_status_check
Revises: 0007_enquiry_admission_lifecycle
"""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op
from sqlalchemy import inspect, text

revision: str = "0008_enquiry_status_check"
down_revision: str | None = "0007_enquiry_admission_lifecycle"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_LEGACY_CONSTRAINT = "ck_enquiries_ck_enquiries_status_valid"
_CURRENT_CONSTRAINT = "ck_enquiries_status_valid"


def upgrade() -> None:
    checks = {
        check["name"]: (check.get("sqltext") or "").lower()
        for check in inspect(op.get_bind()).get_check_constraints("enquiries")
    }
    if _LEGACY_CONSTRAINT not in checks:
        return
    if "admission_interested" not in checks.get(_CURRENT_CONSTRAINT, ""):
        raise RuntimeError(
            "Cannot remove the legacy enquiry status check without the expanded status check."
        )
    op.execute(
        "ALTER TABLE public.enquiries DROP CONSTRAINT "
        '"ck_enquiries_ck_enquiries_status_valid"'
    )


def downgrade() -> None:
    bind = op.get_bind()
    has_new_status = bind.execute(
        text("SELECT 1 FROM enquiries WHERE status = 'admission_interested' LIMIT 1")
    ).first()
    if has_new_status is not None:
        raise RuntimeError(
            "Cannot restore the legacy enquiry status check while admission_interested enquiries exist."
        )
    checks = {
        check["name"]
        for check in inspect(bind).get_check_constraints("enquiries")
    }
    if _LEGACY_CONSTRAINT not in checks:
        op.execute(
            "ALTER TABLE public.enquiries ADD CONSTRAINT "
            "ck_enquiries_ck_enquiries_status_valid CHECK "
            "(status IN ('new', 'contacted', 'follow_up', 'converted', 'lost'))"
        )
