"""Student learning progress schemas."""

from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.base import SkillStatus
from app.schemas.common import TimestampedRead


class LessonProgressCreate(BaseModel):
    student_id: UUID
    enrollment_id: UUID | None = None
    booking_id: UUID | None = None
    instructor_id: UUID | None = None
    skill_area: str = Field(min_length=2, max_length=120)
    score: int = Field(default=0, ge=0, le=100)
    status: SkillStatus = SkillStatus.PRACTICING
    strengths: str | None = None
    areas_to_improve: str | None = None
    instructor_remarks: str | None = None
    evaluated_at: datetime | None = None


class LessonProgressUpdate(BaseModel):
    skill_area: str | None = Field(default=None, min_length=2, max_length=120)
    score: int | None = Field(default=None, ge=0, le=100)
    status: SkillStatus | None = None
    strengths: str | None = None
    areas_to_improve: str | None = None
    instructor_remarks: str | None = None


class LessonProgressRead(TimestampedRead):
    school_id: UUID
    student_id: UUID
    enrollment_id: UUID | None = None
    booking_id: UUID | None = None
    instructor_id: UUID | None = None
    skill_area: str
    score: int
    status: SkillStatus
    strengths: str | None = None
    areas_to_improve: str | None = None
    instructor_remarks: str | None = None
    evaluated_at: datetime


class StudentProgressSummary(BaseModel):
    student_id: UUID
    total_evaluations: int
    average_score: float
    mastered_skills: int
    competent_skills: int
    practicing_skills: int
    not_started_skills: int
    completed_lessons: int
    total_enrolled_lessons: int
    completion_percentage: float
    evaluations: list[LessonProgressRead]
