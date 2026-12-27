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
from app.models.booking import Booking
from app.models.course import Course
from app.models.progress import LessonProgress
from app.models.student import Enrollment, Student
from app.models.instructor import Instructor
from app.schemas.progress import (
    LessonProgressCreate,
    LessonProgressRead,
    LessonProgressUpdate,
    StudentProgressSummary,
)

router = APIRouter(prefix="/progress", tags=["Learning Progress"])


def _require_assigned_student(
    ctx: SchoolContext,
    db: Session,
    student_id: uuid.UUID,
) -> Instructor:
    instructor = get_current_instructor_record(ctx, db)
    if instructor is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Instructor profile is not linked to your account.",
        )
    enrollment_assignment = db.execute(
        select(Enrollment.id).where(
            Enrollment.school_id == ctx.school_id,
            Enrollment.student_id == student_id,
            Enrollment.assigned_instructor_id == instructor.id,
        ).limit(1)
    ).first()
    booking_assignment = db.execute(
        select(Booking.id).where(
            Booking.school_id == ctx.school_id,
            Booking.student_id == student_id,
            Booking.instructor_id == instructor.id,
        ).limit(1)
    ).first()
    if enrollment_assignment is None and booking_assignment is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Instructors may only access students assigned to them.",
        )
    return instructor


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
    student_exists = db.execute(
        select(Student.id).where(
            Student.id == payload.student_id,
            Student.school_id == ctx.school_id,
        )
    ).first()
    if student_exists is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")

    instructor_id = payload.instructor_id
    if ctx.role == UserRole.INSTRUCTOR:
        instructor = _require_assigned_student(ctx, db, payload.student_id)
        if instructor_id is not None and instructor_id != instructor.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Instructors may only record their own evaluations.")
        instructor_id = instructor.id
    elif instructor_id is not None and db.execute(
        select(Instructor.id).where(
            Instructor.id == instructor_id,
            Instructor.school_id == ctx.school_id,
        )
    ).first() is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Instructor not found.")

    if payload.enrollment_id is not None:
        enrollment = db.execute(
            select(Enrollment).where(
            Enrollment.id == payload.enrollment_id,
            Enrollment.school_id == ctx.school_id,
            Enrollment.student_id == payload.student_id,
            )
        ).scalar_one_or_none()
        if enrollment is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Enrollment not found for this student.")
        if (
            ctx.role == UserRole.INSTRUCTOR
            and enrollment.assigned_instructor_id is not None
            and enrollment.assigned_instructor_id != instructor_id
        ):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="This enrollment is assigned to another instructor.")

    if payload.booking_id is not None:
        booking = db.execute(
            select(Booking).where(
                Booking.id == payload.booking_id,
                Booking.school_id == ctx.school_id,
                Booking.student_id == payload.student_id,
            )
        ).scalar_one_or_none()
        if booking is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found for this student.")
        if ctx.role == UserRole.INSTRUCTOR and booking.instructor_id != instructor_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Instructors may only evaluate their own lessons.")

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
    elif ctx.role == UserRole.INSTRUCTOR:
        _require_assigned_student(ctx, db, student_id)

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
    if ctx.role == UserRole.INSTRUCTOR:
        instructor = _require_assigned_student(ctx, db, entry.student_id)
        if entry.instructor_id != instructor.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Instructors may only update their own evaluations.",
            )

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(entry, field, value.value if hasattr(value, "value") else value)
    db.commit()
    db.refresh(entry)
    return LessonProgressRead.model_validate(entry)
