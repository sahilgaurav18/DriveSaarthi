"""Lesson booking and scheduling schemas."""

from __future__ import annotations

from datetime import datetime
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
    status: BookingStatus
    cancellation_reason: str | None = None
    cancelled_by_id: UUID | None = None
    instructor_notes: str | None = None
    student_feedback: str | None = None
    rating: int | None = None
