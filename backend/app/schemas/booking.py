"""Lesson booking and scheduling schemas."""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, Field, model_validator

from app.models.base import BookingStatus
from app.schemas.common import TimestampedRead


class BookingCreate(BaseModel):
    student_id: UUID
    enrollment_id: UUID | None = None
    instructor_id: UUID
    vehicle_id: UUID | None = None
    lesson_number: int | None = Field(default=None, ge=1)
    scheduled_start: datetime
    scheduled_end: datetime
    pickup_location: str | None = Field(default=None, max_length=300)
    is_trial: bool = False
    preferred_instructor_gender: str | None = Field(
        default=None,
        pattern=r"^(female|male|non_binary|unspecified|any)$",
    )
    instructor_notes: str | None = None

    @model_validator(mode="after")
    def validate_window(self) -> BookingCreate:
        if self.scheduled_end <= self.scheduled_start:
            raise ValueError("scheduled_end must be after scheduled_start.")
        return self


class BookingUpdate(BaseModel):
    instructor_id: UUID | None = None
    vehicle_id: UUID | None = None
    scheduled_start: datetime | None = None
    scheduled_end: datetime | None = None
    pickup_location: str | None = Field(default=None, max_length=300)
    preferred_instructor_gender: str | None = Field(
        default=None,
        pattern=r"^(female|male|non_binary|unspecified|any)$",
    )
    status: BookingStatus | None = None
    cancellation_reason: str | None = None
    instructor_notes: str | None = None


class BookingFeedbackUpdate(BaseModel):
    student_feedback: str | None = Field(default=None, max_length=2000)
    rating: int = Field(ge=1, le=5)


class BookingStatusUpdate(BaseModel):
    status: BookingStatus
    cancellation_reason: str | None = None
    instructor_notes: str | None = None


class BookingCancelRequest(BaseModel):
    cancellation_reason: str | None = Field(default=None, max_length=500)


class TrialConvertRequest(BaseModel):
    course_id: UUID
    assigned_instructor_id: UUID | None = None
    start_date: date | None = None
    agreed_fee: Decimal | None = Field(default=None, ge=Decimal("0"))
    discount_amount: Decimal = Field(default=Decimal("0.00"), ge=Decimal("0"))
    auto_create_invoice: bool = True


class BookingAvailabilitySlot(BaseModel):
    scheduled_start: datetime
    scheduled_end: datetime
    instructor_id: UUID
    instructor_name: str
    instructor_gender: str | None = None
    available: bool


class BookingRead(TimestampedRead):
    school_id: UUID
    student_id: UUID
    enrollment_id: UUID | None = None
    instructor_id: UUID
    vehicle_id: UUID | None = None
    lesson_number: int | None = None
    scheduled_start: datetime
    scheduled_end: datetime
    pickup_location: str | None = None
    is_trial: bool = False
    counts_toward_course: bool = True
    is_extra_lesson: bool = False
    lesson_counted: bool = False
    late_cancel_charged: bool = False
    cancelled_at: datetime | None = None
    preferred_instructor_gender: str | None = None
    extra_invoice_id: UUID | None = None
    status: BookingStatus
    cancellation_reason: str | None = None
    cancelled_by_id: UUID | None = None
    instructor_notes: str | None = None
    student_feedback: str | None = None
    rating: int | None = None
