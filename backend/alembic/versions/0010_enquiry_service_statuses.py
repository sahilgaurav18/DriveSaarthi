"""Add staff-managed enquiry service statuses.

Revision ID: 0010_enquiry_service_statuses
Revises: 0009_vehicle_instructor_assignment
"""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op
from sqlalchemy import inspect, text

revision: str = "0010_enquiry_service_statuses"
down_revision: str | None = "0009_vehicle_instructor_assignment"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_STATUSES = (
    "new",
    "assigned",
    "in_progress",
    "responded",
    "closed",
    "contacted",
    "follow_up",
    "admission_interested",
    "converted",
    "lost",
)
_LEGACY_STATUSES = (
    "new",
    "contacted",
    "follow_up",
    "admission_interested",
    "converted",
    "lost",
)


def _status_constraint() -> tuple[str | None, str]:
    checks = inspect(op.get_bind()).get_check_constraints("enquiries")
    for check in checks:
        sqltext = (check.get("sqltext") or "").lower()
        if (
            check.get("name") in {"ck_enquiries_status_valid", "status_valid"}
            or ("'admission_interested'" in sqltext and "'converted'" in sqltext)
        ):
            return check.get("name"), sqltext
    return None, ""


def upgrade() -> None:
    constraint_name, definition = _status_constraint()
    if all(f"'{status}'" in definition for status in _STATUSES):
        return

    with op.batch_alter_table("enquiries") as batch:
        if constraint_name is not None:
            batch.drop_constraint(constraint_name, type_="check")
        batch.create_check_constraint(
            "status_valid",
            "status IN (" + ", ".join(f"'{status}'" for status in _STATUSES) + ")",
        )


def downgrade() -> None:
    bind = op.get_bind()
    has_new_status = bind.execute(
        text(
            "SELECT 1 FROM enquiries "
            "WHERE status IN ('assigned', 'in_progress', 'responded', 'closed') LIMIT 1"
        )
    ).first()
    if has_new_status is not None:
        raise RuntimeError(
            "Cannot remove service enquiry statuses while records still use them."
        )

    constraint_name, _ = _status_constraint()
    with op.batch_alter_table("enquiries") as batch:
        if constraint_name is not None:
            batch.drop_constraint(constraint_name, type_="check")
        batch.create_check_constraint(
            "status_valid",
            "status IN (" + ", ".join(f"'{status}'" for status in _LEGACY_STATUSES) + ")",
        )
