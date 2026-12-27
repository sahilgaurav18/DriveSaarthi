"""Persist each vehicle's primary instructor assignment.

Revision ID: 0009_vehicle_instructor_assignment
Revises: 0008_enquiry_status_check
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy import inspect, text

revision: str = "0009_vehicle_instructor_assignment"
down_revision: str | None = "0008_enquiry_status_check"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    inspector = inspect(op.get_bind())
    columns = {column["name"] for column in inspector.get_columns("vehicles")}
    if "assigned_instructor_id" not in columns:
        op.add_column(
            "vehicles",
            sa.Column("assigned_instructor_id", sa.Uuid(), nullable=True),
        )

    foreign_keys = {
        foreign_key.get("name")
        for foreign_key in inspector.get_foreign_keys("vehicles")
    }
    if "fk_vehicles_assigned_instructor_id_instructors" not in foreign_keys:
        op.create_foreign_key(
            "fk_vehicles_assigned_instructor_id_instructors",
            "vehicles",
            "instructors",
            ["assigned_instructor_id"],
            ["id"],
            ondelete="SET NULL",
        )

    indexes = {index["name"] for index in inspector.get_indexes("vehicles")}
    if "uq_vehicles_school_instructor" not in indexes:
        op.create_index(
            "uq_vehicles_school_instructor",
            "vehicles",
            ["school_id", "assigned_instructor_id"],
            unique=True,
            postgresql_where=text("assigned_instructor_id IS NOT NULL"),
            sqlite_where=text("assigned_instructor_id IS NOT NULL"),
        )


def downgrade() -> None:
    op.drop_index("uq_vehicles_school_instructor", table_name="vehicles")
    op.drop_constraint(
        "fk_vehicles_assigned_instructor_id_instructors",
        "vehicles",
        type_="foreignkey",
    )
    op.drop_column("vehicles", "assigned_instructor_id")
