"""Student and course enrollment models."""

from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import (
    Base,
    EnrollmentStatus,
    StudentStatus,
    TenantMixin,
    TimestampMixin,
    UUIDPrimaryKeyMixin,
    utcnow,
)


class Student(Base, UUIDPrimaryKeyMixin, TenantMixin, TimestampMixin):
    """Student registered and admitted at a driving school."""

    __tablename__ = "students"
    __table_args__ = (
        UniqueConstraint("school_id", "admission_number", name="uq_students_school_admission_no"),
        Index(
            "uq_students_school_user",
            "school_id",
            "user_id",
            unique=True,
            postgresql_where=text("user_id IS NOT NULL"),
            sqlite_where=text("user_id IS NOT NULL"),
        ),
        CheckConstraint(
            "status IN ('inquiry', 'active', 'on_hold', 'completed', 'dropped')",
            name="status_valid",
        ),
        CheckConstraint(
            "admission_status IN ('admission_processing', 'documents_pending', 'payment_pending', 'admitted', 'rejected', 'cancelled')",
            name="admission_status_valid",
        ),
        Index("ix_students_school_status", "school_id", "status"),
        Index("ix_students_school_phone", "school_id", "phone"),
    )

    user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    admission_number: Mapped[str] = mapped_column(String(50), nullable=False)
    full_name: Mapped[str] = mapped_column(String(200), nullable=False)
    email: Mapped[str | None] = mapped_column(String(320), nullable=True)
    phone: Mapped[str] = mapped_column(String(30), nullable=False)
    date_of_birth: Mapped[date | None] = mapped_column(Date, nullable=True)
    gender: Mapped[str | None] = mapped_column(String(30), nullable=True)
    blood_group: Mapped[str | None] = mapped_column(String(10), nullable=True)
    guardian_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    emergency_contact_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    emergency_contact_phone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    address: Mapped[str | None] = mapped_column(Text, nullable=True)
    city: Mapped[str | None] = mapped_column(String(120), nullable=True)
    state: Mapped[str | None] = mapped_column(String(120), nullable=True)
    pincode: Mapped[str | None] = mapped_column(String(20), nullable=True)
    id_proof_type: Mapped[str | None] = mapped_column(String(50), nullable=True)
    id_proof_number: Mapped[str | None] = mapped_column(String(100), nullable=True)
    # Private Supabase Storage object paths (never public URLs for sensitive IDs).
    id_proof_document_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    photo_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    admission_date: Mapped[date] = mapped_column(Date, default=date.today, nullable=False)
    admission_status: Mapped[str] = mapped_column(
        String(30),
        default="admitted",
        nullable=False,
    )
    batch_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    section: Mapped[str | None] = mapped_column(String(80), nullable=True)
    status: Mapped[str] = mapped_column(
        String(30),
        default=StudentStatus.ACTIVE.value,
        nullable=False,
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    enrollments: Mapped[list[Enrollment]] = relationship(
        "Enrollment",
        back_populates="student",
        cascade="all, delete-orphan",
    )

    def __repr__(self) -> str:
        return f"<Student id={self.id} admission={self.admission_number!r}>"


class StudentAdmissionEvent(Base, UUIDPrimaryKeyMixin, TenantMixin):
    """Immutable audit event for admission lifecycle changes."""

    __tablename__ = "student_admission_events"
    __table_args__ = (
        Index("ix_student_admission_events_student_created", "student_id", "created_at"),
    )

    student_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("students.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    actor_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    from_status: Mapped[str] = mapped_column(String(30), nullable=False)
    to_status: Mapped[str] = mapped_column(String(30), nullable=False)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        nullable=False,
    )


class Enrollment(Base, UUIDPrimaryKeyMixin, TenantMixin, TimestampMixin):
    """Links a student to a course package with agreed pricing and progress."""

    __tablename__ = "enrollments"
    __table_args__ = (
        CheckConstraint(
            "status IN ('active', 'paused', 'completed', 'cancelled')",
            name="status_valid",
        ),
        CheckConstraint("agreed_fee >= 0", name="agreed_fee_non_negative"),
        CheckConstraint("discount_amount >= 0", name="discount_non_negative"),
        CheckConstraint("completed_lessons >= 0", name="completed_lessons_non_negative"),
        CheckConstraint("lesson_balance_adjusted >= 0", name="lesson_balance_adjusted_non_negative"),
        CheckConstraint("extra_lessons_charged >= 0", name="extra_lessons_charged_non_negative"),
        Index("ix_enrollments_school_student", "school_id", "student_id"),
        Index("ix_enrollments_school_status", "school_id", "status"),
    )

    student_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("students.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    course_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("courses.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    assigned_instructor_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("instructors.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    enrolled_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        nullable=False,
    )
    start_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    target_completion_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    agreed_fee: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    discount_amount: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=Decimal("0.00"),
        nullable=False,
    )
    completed_lessons: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    lesson_balance_adjusted: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"), nullable=False)
    extra_lessons_charged: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"), nullable=False)
    signature_document_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    signed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    signed_by_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    signed_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    status: Mapped[str] = mapped_column(
        String(30),
        default=EnrollmentStatus.ACTIVE.value,
        nullable=False,
    )

    student: Mapped[Student] = relationship("Student", back_populates="enrollments")

    def __repr__(self) -> str:
        return f"<Enrollment id={self.id} student_id={self.student_id} course_id={self.course_id}>"
