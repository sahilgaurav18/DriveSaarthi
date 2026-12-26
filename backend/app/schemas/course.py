"""Course and package schemas."""

from __future__ import annotations

from decimal import Decimal
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.base import VehicleCategory
from app.schemas.common import TimestampedRead


class CourseCreate(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    code: str = Field(min_length=2, max_length=50)
    description: str | None = None
    vehicle_category: VehicleCategory = VehicleCategory.FOUR_WHEELER
    duration_days: int = Field(default=30, gt=0, le=365)
    total_lessons: int = Field(default=15, gt=0, le=200)
    lesson_duration_minutes: int = Field(default=60, gt=0, le=300)
    base_fee: Decimal = Field(default=Decimal("0.00"), ge=Decimal("0"))
    includes_licence_assistance: bool = True
    syllabus: list[dict[str, Any]] | None = None
    is_active: bool = True


class CourseUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=200)
    code: str | None = Field(default=None, min_length=2, max_length=50)
    description: str | None = None
    vehicle_category: VehicleCategory | None = None
    duration_days: int | None = Field(default=None, gt=0, le=365)
    total_lessons: int | None = Field(default=None, gt=0, le=200)
    lesson_duration_minutes: int | None = Field(default=None, gt=0, le=300)
    base_fee: Decimal | None = Field(default=None, ge=Decimal("0"))
    includes_licence_assistance: bool | None = None
    syllabus: list[dict[str, Any]] | None = None
    is_active: bool | None = None


class CourseRead(TimestampedRead):
    school_id: UUID
    name: str
    code: str
    description: str | None = None
    vehicle_category: VehicleCategory
    duration_days: int
    total_lessons: int
    lesson_duration_minutes: int
    base_fee: Decimal
    includes_licence_assistance: bool
    syllabus: list[dict[str, Any]] | None = None
    is_active: bool
