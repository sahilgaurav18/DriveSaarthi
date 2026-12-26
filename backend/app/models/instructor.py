"""Instructor model."""

from __future__ import annotations

import uuid
from datetime import date
from decimal import Decimal
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Date,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TenantMixin, TimestampMixin, UUIDPrimaryKeyMixin


class Instructor(Base, UUIDPrimaryKeyMixin, TenantMixin, TimestampMixin):
    """Driving instructor belonging to a school."""

    __tablename__ = "instructors"
    __table_args__ = (
        UniqueConstraint("school_id", "employee_code", name="uq_instructors_school_employee_code"),
        UniqueConstraint("school_id", "user_id", name="uq_instructors_school_user"),
        CheckConstraint("max_daily_lessons > 0", name="max_daily_lessons_positive"),
        CheckConstraint("hourly_rate >= 0", name="hourly_rate_non_negative"),
        CheckConstraint(
            "gender IS NULL OR gender IN ('female', 'male', 'non_binary', 'unspecified')",
            name="gender_valid",
        ),
        Index("ix_instructors_school_active", "school_id", "is_active"),
    )

    user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    employee_code: Mapped[str] = mapped_column(String(50), nullable=False)
    full_name: Mapped[str] = mapped_column(String(200), nullable=False)
    email: Mapped[str | None] = mapped_column(String(320), nullable=True)
    phone: Mapped[str] = mapped_column(String(30), nullable=False)
    gender: Mapped[str | None] = mapped_column(String(20), nullable=True)
    licence_number: Mapped[str] = mapped_column(String(80), nullable=False)
    licence_expiry: Mapped[date | None] = mapped_column(Date, nullable=True)
    specializations: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    hourly_rate: Mapped[Decimal] = mapped_column(
        Numeric(10, 2),
        default=Decimal("0.00"),
        nullable=False,
    )
    max_daily_lessons: Mapped[int] = mapped_column(Integer, default=8, nullable=False)
    working_hours: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    def __repr__(self) -> str:
        return f"<Instructor id={self.id} name={self.full_name!r}>"
