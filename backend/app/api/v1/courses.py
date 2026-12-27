"""Course and package management endpoints."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import (
    PaginationParams,
    SchoolContext,
    build_paginated,
    get_current_instructor_record,
    get_current_membership,
    get_current_student_record,
    get_pagination,
    require_school_staff,
)
from app.core.database import get_db, handle_integrity_error
from app.models.base import UserRole, VehicleCategory
from app.models.booking import Booking
from app.models.course import Course
from app.models.student import Enrollment
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.course import CourseCreate, CourseRead, CourseUpdate

router = APIRouter(prefix="/courses", tags=["Courses"])


def _instructor_assigned_course_ids(
    db: Session,
    school_id: uuid.UUID,
    instructor_id: uuid.UUID,
) -> set[uuid.UUID]:
    enrolled_cids = db.execute(
        select(Enrollment.course_id).where(
            Enrollment.school_id == school_id,
            Enrollment.assigned_instructor_id == instructor_id,
        )
    ).scalars().all()
    booked_cids = db.execute(
        select(Enrollment.course_id)
        .join(Booking, Booking.enrollment_id == Enrollment.id)
        .where(
            Booking.school_id == school_id,
            Booking.instructor_id == instructor_id,
        )
    ).scalars().all()
    return set(enrolled_cids) | set(booked_cids)


@router.get(
    "",
    response_model=PaginatedResponse[CourseRead],
    summary="List courses offered by the current driving school",
)
def list_courses(
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
    pagination: Annotated[PaginationParams, Depends(get_pagination)],
    is_active: bool | None = Query(default=None),
    vehicle_category: VehicleCategory | None = Query(default=None),
) -> dict:
    filters = [Course.school_id == ctx.school_id]
    if ctx.role == UserRole.STUDENT:
        # Students may only browse published/active courses (never unpublished/archived ones).
        filters.append(Course.is_active.is_(True))
    elif ctx.role == UserRole.INSTRUCTOR:
        instructor = get_current_instructor_record(ctx, db)
        if instructor is None:
            return build_paginated([], 0, pagination)
        assigned_cids = _instructor_assigned_course_ids(db, ctx.school_id, instructor.id)
        if not assigned_cids:
            return build_paginated([], 0, pagination)
        filters.append(Course.id.in_(assigned_cids))
        if is_active is not None:
            filters.append(Course.is_active.is_(is_active))
    elif is_active is not None:
        filters.append(Course.is_active.is_(is_active))
    if vehicle_category is not None:
        filters.append(Course.vehicle_category == vehicle_category.value)

    total = db.execute(select(func.count(Course.id)).where(*filters)).scalar_one()
    rows = db.execute(
        select(Course)
        .where(*filters)
        .order_by(Course.created_at.desc())
        .offset(pagination.offset)
        .limit(pagination.page_size)
    ).scalars().all()
    return build_paginated([CourseRead.model_validate(c) for c in rows], total, pagination)


@router.post(
    "",
    response_model=CourseRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new course package",
)
def create_course(
    payload: CourseCreate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> CourseRead:
    course = Course(
        school_id=ctx.school_id,
        name=payload.name,
        code=payload.code.upper(),
        description=payload.description,
        vehicle_category=payload.vehicle_category.value,
        duration_days=payload.duration_days,
        total_lessons=payload.total_lessons,
        lesson_duration_minutes=payload.lesson_duration_minutes,
        base_fee=payload.base_fee,
        includes_licence_assistance=payload.includes_licence_assistance,
        syllabus=payload.syllabus,
        is_active=payload.is_active,
    )
    db.add(course)
    try:
        db.commit()
        db.refresh(course)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=handle_integrity_error(exc),
        ) from exc
    return CourseRead.model_validate(course)


@router.get(
    "/{course_id}",
    response_model=CourseRead,
    summary="Get course details",
)
def get_course(
    course_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
) -> CourseRead:
    course = db.execute(
        select(Course).where(Course.id == course_id, Course.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if course is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")
    if ctx.role == UserRole.STUDENT and not course.is_active:
        student = get_current_student_record(ctx, db)
        has_enrollment = student is not None and db.execute(
            select(Enrollment.id).where(
                Enrollment.school_id == ctx.school_id,
                Enrollment.student_id == student.id,
                Enrollment.course_id == course.id,
            ).limit(1)
        ).first() is not None
        if not has_enrollment:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")
    elif ctx.role == UserRole.INSTRUCTOR:
        instructor = get_current_instructor_record(ctx, db)
        if instructor is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")
        assigned_cids = _instructor_assigned_course_ids(db, ctx.school_id, instructor.id)
        if course.id not in assigned_cids:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")
    return CourseRead.model_validate(course)


@router.patch(
    "/{course_id}",
    response_model=CourseRead,
    summary="Update a course package",
)
def update_course(
    course_id: uuid.UUID,
    payload: CourseUpdate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> CourseRead:
    course = db.execute(
        select(Course).where(Course.id == course_id, Course.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if course is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")

    updates = payload.model_dump(exclude_unset=True)
    if "code" in updates and updates["code"] is not None:
        updates["code"] = updates["code"].upper()
    for field, value in updates.items():
        setattr(course, field, value.value if hasattr(value, "value") else value)
    try:
        db.commit()
        db.refresh(course)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=handle_integrity_error(exc),
        ) from exc
    return CourseRead.model_validate(course)


@router.delete(
    "/{course_id}",
    response_model=MessageResponse,
    summary="Delete a course package (if unused)",
)
def delete_course(
    course_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> MessageResponse:
    course = db.execute(
        select(Course).where(Course.id == course_id, Course.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if course is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")
    try:
        db.delete(course)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete course because students are enrolled in it. Deactivate it instead.",
        ) from exc
    return MessageResponse(message="Course deleted.")
