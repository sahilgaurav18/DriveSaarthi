"""Student learning progress and skill evaluation endpoints."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import (
    SchoolContext,
    get_current_instructor_record,
    get_current_membership,
    get_current_student_record,
    require_instructor,
)
from app.core.database import get_db
from app.models.base import SkillStatus, UserRole, utcnow
from app.models.course import Course
from app.models.progress import LessonProgress
from app.models.student import Enrollment, Student
from app.schemas.progress import (
    LessonProgressCreate,
    LessonProgressRead,
    LessonProgressUpdate,
    StudentProgressSummary,
)

router = APIRouter(prefix="/progress", tags=["Learning Progress"])


@router.post(
    "",
    response_model=LessonProgressRead,
    status_code=status.HTTP_201_CREATED,
    summary="Record a student skill evaluation (Instructor or Management)",
)
def create_progress_entry(
    payload: LessonProgressCreate,
    ctx: Annotated[SchoolContext, Depends(require_instructor)],
    db: Annotated[Session, Depends(get_db)],
) -> LessonProgressRead:
    if not db.execute(
        select(Student.id).where(Student.id == payload.student_id, Student.school_id == ctx.school_id)
    ).first():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")

    instructor_id = payload.instructor_id
    if ctx.role == UserRole.INSTRUCTOR and instructor_id is None:
        inst = get_current_instructor_record(ctx, db)
        instructor_id = inst.id if inst else None

    entry = LessonProgress(
        school_id=ctx.school_id,
        student_id=payload.student_id,
        enrollment_id=payload.enrollment_id,
        booking_id=payload.booking_id,
        instructor_id=instructor_id,
        skill_area=payload.skill_area,
        score=payload.score,
        status=payload.status.value,
        strengths=payload.strengths,
        areas_to_improve=payload.areas_to_improve,
        instructor_remarks=payload.instructor_remarks,
        evaluated_at=payload.evaluated_at or utcnow(),
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return LessonProgressRead.model_validate(entry)


@router.get(
    "/students/{student_id}",
    response_model=StudentProgressSummary,
    summary="Get aggregated learning progress summary for a student",
)
def get_student_progress_summary(
    student_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
    enrollment_id: uuid.UUID | None = Query(default=None),
) -> StudentProgressSummary:
    student = db.execute(
        select(Student).where(Student.id == student_id, Student.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if student is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")

    if ctx.role == UserRole.STUDENT:
        own_student = get_current_student_record(ctx, db)
        if own_student is None or own_student.id != student_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    prog_filters = [
        LessonProgress.school_id == ctx.school_id,
        LessonProgress.student_id == student_id,
    ]
    enr_filters = [
        Enrollment.school_id == ctx.school_id,
        Enrollment.student_id == student_id,
    ]
    if enrollment_id is not None:
        prog_filters.append(LessonProgress.enrollment_id == enrollment_id)
        enr_filters.append(Enrollment.id == enrollment_id)

    evaluations = db.execute(
        select(LessonProgress).where(*prog_filters).order_by(LessonProgress.evaluated_at.desc())
    ).scalars().all()

    enrollment_rows = db.execute(
        select(Enrollment, Course)
        .join(Course, Course.id == Enrollment.course_id)
        .where(*enr_filters)
    ).all()

    completed_lessons = sum(e.completed_lessons for e, _ in enrollment_rows)
    total_enrolled_lessons = sum(c.total_lessons for _, c in enrollment_rows)
    completion_pct = (
        round((completed_lessons / total_enrolled_lessons) * 100.0, 2)
        if total_enrolled_lessons > 0
        else 0.0
    )
    avg_score = (
        round(sum(ev.score for ev in evaluations) / len(evaluations), 2)
        if evaluations
        else 0.0
    )

    return StudentProgressSummary(
        student_id=student_id,
        total_evaluations=len(evaluations),
        average_score=avg_score,
        mastered_skills=sum(1 for ev in evaluations if ev.status == SkillStatus.MASTERED.value),
        competent_skills=sum(1 for ev in evaluations if ev.status == SkillStatus.COMPETENT.value),
        practicing_skills=sum(1 for ev in evaluations if ev.status == SkillStatus.PRACTICING.value),
        not_started_skills=sum(1 for ev in evaluations if ev.status == SkillStatus.NOT_STARTED.value),
        completed_lessons=completed_lessons,
        total_enrolled_lessons=total_enrolled_lessons,
        completion_percentage=min(100.0, completion_pct),
        evaluations=[LessonProgressRead.model_validate(ev) for ev in evaluations],
    )


@router.patch(
    "/{progress_id}",
    response_model=LessonProgressRead,
    summary="Update a skill evaluation record",
)
def update_progress_entry(
    progress_id: uuid.UUID,
    payload: LessonProgressUpdate,
    ctx: Annotated[SchoolContext, Depends(require_instructor)],
    db: Annotated[Session, Depends(get_db)],
) -> LessonProgressRead:
    entry = db.execute(
        select(LessonProgress).where(
            LessonProgress.id == progress_id,
            LessonProgress.school_id == ctx.school_id,
        )
    ).scalar_one_or_none()
    if entry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Progress entry not found.")

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(entry, field, value.value if hasattr(value, "value") else value)
    db.commit()
    db.refresh(entry)
    return LessonProgressRead.model_validate(entry)
