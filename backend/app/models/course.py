"""Course and training package models."""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import (
    Base,
    TenantMixin,
    TimestampMixin,
    UUIDPrimaryKeyMixin,
    VehicleCategory,
)


class Course(Base, UUIDPrimaryKeyMixin, TenantMixin, TimestampMixin):
    """Training course / fee package offered by a driving school."""

    __tablename__ = "courses"
    __table_args__ = (
        UniqueConstraint("school_id", "code", name="uq_courses_school_code"),
        CheckConstraint(
            "vehicle_category IN ('two_wheeler', 'three_wheeler', 'four_wheeler', 'commercial', 'refresher', 'custom')",
            name="vehicle_category_valid",
        ),
        CheckConstraint("total_lessons > 0", name="total_lessons_positive"),
        CheckConstraint("duration_days > 0", name="duration_days_positive"),
        CheckConstraint("lesson_duration_minutes > 0", name="lesson_duration_positive"),
        CheckConstraint("base_fee >= 0", name="base_fee_non_negative"),
        Index("ix_courses_school_active", "school_id", "is_active"),
    )

    name: Mapped[str] = mapped_column(String(200), nullable=False)
    code: Mapped[str] = mapped_column(String(50), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    vehicle_category: Mapped[str] = mapped_column(
        String(40),
        default=VehicleCategory.FOUR_WHEELER.value,
        nullable=False,
    )
    duration_days: Mapped[int] = mapped_column(Integer, default=30, nullable=False)
    total_lessons: Mapped[int] = mapped_column(Integer, default=15, nullable=False)
    lesson_duration_minutes: Mapped[int] = mapped_column(Integer, default=60, nullable=False)
    base_fee: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)
    includes_licence_assistance: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    syllabus: Mapped[list[dict[str, Any]] | None] = mapped_column(JSON, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    def __repr__(self) -> str:
        return f"<Course id={self.id} code={self.code!r}>"
