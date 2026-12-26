"""Student learning progress and skill evaluation model."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import (
    Base,
    SkillStatus,
    TenantMixin,
    TimestampMixin,
    UUIDPrimaryKeyMixin,
    utcnow,
)


class LessonProgress(Base, UUIDPrimaryKeyMixin, TenantMixin, TimestampMixin):
    """Structured skill evaluation recorded per student lesson (AI-analytics ready)."""

    __tablename__ = "lesson_progress"
    __table_args__ = (
        CheckConstraint(
            "status IN ('not_started', 'practicing', 'competent', 'mastered')",
            name="status_valid",
        ),
        CheckConstraint("score >= 0 AND score <= 100", name="score_range"),
        Index("ix_lesson_progress_school_student", "school_id", "student_id"),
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
    booking_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("bookings.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    instructor_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("instructors.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    skill_area: Mapped[str] = mapped_column(String(120), nullable=False)
    score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    status: Mapped[str] = mapped_column(
        String(30),
        default=SkillStatus.PRACTICING.value,
        nullable=False,
    )
    strengths: Mapped[str | None] = mapped_column(Text, nullable=True)
    areas_to_improve: Mapped[str | None] = mapped_column(Text, nullable=True)
    instructor_remarks: Mapped[str | None] = mapped_column(Text, nullable=True)
    evaluated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        nullable=False,
    )

    def __repr__(self) -> str:
        return f"<LessonProgress id={self.id} skill={self.skill_area!r} score={self.score}>"
