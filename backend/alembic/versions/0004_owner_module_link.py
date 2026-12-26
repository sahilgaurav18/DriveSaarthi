"""Link existing `public.owner` table to `schools.owner_id` (non-destructive, idempotent).

Revision ID: 0004_owner_module_link
Revises: 0003_phase2_tables
Create Date: 2026-12-27
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy import inspect

revision: str = "0004_owner_module_link"
down_revision: str | None = "0003_phase2_tables"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    tables = set(inspector.get_table_names())

    # On a fresh database without the Supabase-created `public.owner` table, create it verbatim.
    if "owner" not in tables:
        op.create_table(
            "owner",
            sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
            sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False, unique=True),
            sa.Column("full_name", sa.String(length=200), nullable=False),
            sa.Column("email", sa.String(length=320), nullable=True, unique=True),
            sa.Column("phone", sa.String(length=30), nullable=False),
            sa.Column("address", sa.Text(), nullable=True),
            sa.Column("business_name", sa.String(length=200), nullable=True),
            sa.Column("business_address", sa.Text(), nullable=True),
            sa.Column("business_phone", sa.String(length=30), nullable=True),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )
        op.create_index("ix_owner_user_id", "owner", ["user_id"], unique=True)
    else:
        idx_names = {idx["name"] for idx in inspector.get_indexes("owner")}
        if "ix_owner_user_id" not in idx_names:
            op.create_index("ix_owner_user_id", "owner", ["user_id"], unique=True)

    # Add nullable `schools.owner_id` FK referencing `public.owner(id)` (preserves all existing rows).
    school_cols = {col["name"] for col in inspector.get_columns("schools")}
    if "owner_id" not in school_cols:
        op.add_column("schools", sa.Column("owner_id", sa.Uuid(as_uuid=True), nullable=True))

    school_idx = {idx["name"] for idx in inspector.get_indexes("schools")}
    if "ix_schools_owner_id" not in school_idx:
        op.create_index("ix_schools_owner_id", "schools", ["owner_id"])

    school_fks = {fk["name"] for fk in inspector.get_foreign_keys("schools")}
    if "fk_schools_owner_id_owner" not in school_fks:
        op.create_foreign_key(
            "fk_schools_owner_id_owner",
            "schools",
            "owner",
            ["owner_id"],
            ["id"],
            ondelete="SET NULL",
        )

    # Ensure Row Level Security stays enabled on `public.owner` (PostgreSQL only).
    if bind.dialect.name == "postgresql":
        op.execute("ALTER TABLE public.owner ENABLE ROW LEVEL SECURITY;")


def downgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    school_fks = {fk["name"] for fk in inspector.get_foreign_keys("schools")}
    if "fk_schools_owner_id_owner" in school_fks:
        op.drop_constraint("fk_schools_owner_id_owner", "schools", type_="foreignkey")
    school_idx = {idx["name"] for idx in inspector.get_indexes("schools")}
    if "ix_schools_owner_id" in school_idx:
        op.drop_index("ix_schools_owner_id", table_name="schools")
    school_cols = {col["name"] for col in inspector.get_columns("schools")}
    if "owner_id" in school_cols:
        op.drop_column("schools", "owner_id")

