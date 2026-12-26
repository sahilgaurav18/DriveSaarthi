"""Lesson booking conflict detection and lifecycle helpers."""

from __future__ import annotations

import uuid
from datetime import datetime, time, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.base import BookingStatus
from app.models.booking import Booking
from app.models.instructor import Instructor

ACTIVE_BOOKING_STATUSES: tuple[str, ...] = (
    BookingStatus.SCHEDULED.value,
    BookingStatus.CONFIRMED.value,
    BookingStatus.IN_PROGRESS.value,
)


class BookingConflictError(Exception):
    """Raised when a booking overlaps an existing slot or exceeds capacity."""

    def __init__(self, detail: str) -> None:
        self.detail = detail
        super().__init__(detail)


def ensure_utc(dt: datetime) -> datetime:
    """Normalize naive datetimes to UTC (consistent across SQLite and PostgreSQL)."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def check_booking_conflicts(
    db: Session,
    *,
    school_id: uuid.UUID,
    student_id: uuid.UUID,
    instructor_id: uuid.UUID,
    vehicle_id: uuid.UUID | None,
    scheduled_start: datetime,
    scheduled_end: datetime,
    exclude_booking_id: uuid.UUID | None = None,
) -> None:
    """Validate no overlapping active bookings for instructor, vehicle, or student."""
    start = ensure_utc(scheduled_start)
    end = ensure_utc(scheduled_end)
    if end <= start:
        raise BookingConflictError("scheduled_end must be after scheduled_start.")

    def _base_overlap():
        stmt = select(Booking.id).where(
            Booking.school_id == school_id,
            Booking.status.in_(ACTIVE_BOOKING_STATUSES),
            Booking.scheduled_start < end,
            Booking.scheduled_end > start,
        )
        if exclude_booking_id is not None:
            stmt = stmt.where(Booking.id != exclude_booking_id)
        return stmt

    if db.execute(_base_overlap().where(Booking.instructor_id == instructor_id)).first():
        raise BookingConflictError("Selected instructor already has a booking in this time slot.")

    if vehicle_id is not None:
        if db.execute(_base_overlap().where(Booking.vehicle_id == vehicle_id)).first():
            raise BookingConflictError("Selected vehicle is already booked in this time slot.")

    if db.execute(_base_overlap().where(Booking.student_id == student_id)).first():
        raise BookingConflictError("Student already has a booking in this time slot.")

    # Enforce instructor's daily lesson limit.
    instructor = db.get(Instructor, instructor_id)
    if instructor is not None:
        day_start = datetime.combine(start.date(), time.min, tzinfo=timezone.utc)
        day_end = datetime.combine(start.date(), time.max, tzinfo=timezone.utc)
        count_stmt = select(func.count(Booking.id)).where(
            Booking.school_id == school_id,
            Booking.instructor_id == instructor_id,
            Booking.status.in_(ACTIVE_BOOKING_STATUSES),
            Booking.scheduled_start >= day_start,
            Booking.scheduled_start <= day_end,
        )
        if exclude_booking_id is not None:
            count_stmt = count_stmt.where(Booking.id != exclude_booking_id)
        daily_count = db.execute(count_stmt).scalar_one()
        if daily_count >= instructor.max_daily_lessons:
            raise BookingConflictError(
                f"Instructor has reached their maximum limit of {instructor.max_daily_lessons} lessons for this day."
            )
