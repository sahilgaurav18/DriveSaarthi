"""Lesson booking and scheduling model."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    Uuid,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import (
    Base,
    BookingStatus,
    TenantMixin,
    TimestampMixin,
    UUIDPrimaryKeyMixin,
)


class Booking(Base, UUIDPrimaryKeyMixin, TenantMixin, TimestampMixin):
    """Scheduled practical/theory driving lesson linking student, instructor, and vehicle."""

    __tablename__ = "bookings"
    __table_args__ = (
        CheckConstraint(
            "status IN ('scheduled', 'confirmed', 'in_progress', 'completed', 'cancelled', 'no_show')",
            name="status_valid",
        ),
        CheckConstraint("scheduled_end > scheduled_start", name="end_after_start"),
        CheckConstraint("rating IS NULL OR (rating >= 1 AND rating <= 5)", name="rating_range"),
        CheckConstraint(
            "preferred_instructor_gender IS NULL OR preferred_instructor_gender IN ('female', 'male', 'non_binary', 'unspecified', 'any')",
            name="preferred_gender_valid",
        ),
        Index("ix_bookings_school_start", "school_id", "scheduled_start"),
        Index("ix_bookings_school_status", "school_id", "status"),
        Index("ix_bookings_instructor_window", "instructor_id", "scheduled_start", "scheduled_end"),
        Index("ix_bookings_vehicle_window", "vehicle_id", "scheduled_start", "scheduled_end"),
        Index("ix_bookings_student_window", "student_id", "scheduled_start", "scheduled_end"),
        Index(
            "uq_bookings_extra_invoice_id",
            "extra_invoice_id",
            unique=True,
            postgresql_where=text("extra_invoice_id IS NOT NULL"),
            sqlite_where=text("extra_invoice_id IS NOT NULL"),
        ),
    )

    student_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("students.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    enrollment_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("enrollments.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    instructor_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("instructors.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    vehicle_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("vehicles.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    lesson_number: Mapped[int | None] = mapped_column(Integer, nullable=True)
    scheduled_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    scheduled_end: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    pickup_location: Mapped[str | None] = mapped_column(String(300), nullable=True)
    is_trial: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"), nullable=False)
    counts_toward_course: Mapped[bool] = mapped_column(Boolean, default=True, server_default=text("true"), nullable=False)
    is_extra_lesson: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"), nullable=False)
    lesson_counted: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"), nullable=False)
    late_cancel_charged: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"), nullable=False)
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    preferred_instructor_gender: Mapped[str | None] = mapped_column(String(20), nullable=True)
    extra_invoice_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("invoices.id", ondelete="SET NULL"),
        nullable=True,
    )
    status: Mapped[str] = mapped_column(
        String(30),
        default=BookingStatus.SCHEDULED.value,
        nullable=False,
    )
    cancellation_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    cancelled_by_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    instructor_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    student_feedback: Mapped[str | None] = mapped_column(Text, nullable=True)
    rating: Mapped[int | None] = mapped_column(Integer, nullable=True)

    def __repr__(self) -> str:
        return f"<Booking id={self.id} start={self.scheduled_start} status={self.status!r}>"
