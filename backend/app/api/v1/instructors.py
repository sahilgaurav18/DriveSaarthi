"""Instructor management endpoints."""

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
    get_current_membership,
    get_pagination,
    require_school_staff,
)
from app.core.database import get_db, handle_integrity_error
from app.models.instructor import Instructor
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.instructor import InstructorCreate, InstructorRead, InstructorUpdate

router = APIRouter(prefix="/instructors", tags=["Instructors"])


@router.get(
    "",
    response_model=PaginatedResponse[InstructorRead],
    summary="List instructors in the current driving school",
)
def list_instructors(
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
    pagination: Annotated[PaginationParams, Depends(get_pagination)],
    is_active: bool | None = Query(default=None),
    search: str | None = Query(default=None, max_length=100),
) -> dict:
    filters = [Instructor.school_id == ctx.school_id]
    if is_active is not None:
        filters.append(Instructor.is_active.is_(is_active))
    if search:
        pattern = f"%{search.strip()}%"
        filters.append(Instructor.full_name.ilike(pattern))

    total = db.execute(select(func.count(Instructor.id)).where(*filters)).scalar_one()
    rows = db.execute(
        select(Instructor)
        .where(*filters)
        .order_by(Instructor.full_name.asc())
        .offset(pagination.offset)
        .limit(pagination.page_size)
    ).scalars().all()
    return build_paginated([InstructorRead.model_validate(i) for i in rows], total, pagination)


@router.post(
    "",
    response_model=InstructorRead,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new driving instructor",
)
def create_instructor(
    payload: InstructorCreate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> InstructorRead:
    instructor = Instructor(
        school_id=ctx.school_id,
        user_id=payload.user_id,
        employee_code=payload.employee_code.upper(),
        full_name=payload.full_name,
        email=str(payload.email).lower() if payload.email else None,
        phone=payload.phone,
        licence_number=payload.licence_number.upper(),
        licence_expiry=payload.licence_expiry,
        specializations=payload.specializations,
        hourly_rate=payload.hourly_rate,
        max_daily_lessons=payload.max_daily_lessons,
        working_hours=payload.working_hours,
        is_active=payload.is_active,
    )
    db.add(instructor)
    try:
        db.commit()
        db.refresh(instructor)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=handle_integrity_error(exc),
        ) from exc
    return InstructorRead.model_validate(instructor)


@router.get(
    "/{instructor_id}",
    response_model=InstructorRead,
    summary="Get instructor details",
)
def get_instructor(
    instructor_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
) -> InstructorRead:
    instructor = db.execute(
        select(Instructor).where(
            Instructor.id == instructor_id,
            Instructor.school_id == ctx.school_id,
        )
    ).scalar_one_or_none()
    if instructor is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Instructor not found.")
    return InstructorRead.model_validate(instructor)


@router.patch(
    "/{instructor_id}",
    response_model=InstructorRead,
    summary="Update instructor details",
)
def update_instructor(
    instructor_id: uuid.UUID,
    payload: InstructorUpdate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> InstructorRead:
    instructor = db.execute(
        select(Instructor).where(
            Instructor.id == instructor_id,
            Instructor.school_id == ctx.school_id,
        )
    ).scalar_one_or_none()
    if instructor is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Instructor not found.")

    updates = payload.model_dump(exclude_unset=True)
    if "employee_code" in updates and updates["employee_code"]:
        updates["employee_code"] = updates["employee_code"].upper()
    if "licence_number" in updates and updates["licence_number"]:
        updates["licence_number"] = updates["licence_number"].upper()
    if "email" in updates and updates["email"]:
        updates["email"] = str(updates["email"]).lower()
    for field, value in updates.items():
        setattr(instructor, field, value)
    try:
        db.commit()
        db.refresh(instructor)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=handle_integrity_error(exc),
        ) from exc
    return InstructorRead.model_validate(instructor)


@router.delete(
    "/{instructor_id}",
    response_model=MessageResponse,
    summary="Delete an instructor (if no bookings exist)",
)
def delete_instructor(
    instructor_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> MessageResponse:
    instructor = db.execute(
        select(Instructor).where(
            Instructor.id == instructor_id,
            Instructor.school_id == ctx.school_id,
        )
    ).scalar_one_or_none()
    if instructor is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Instructor not found.")
    try:
        db.delete(instructor)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Instructor has associated bookings. Deactivate them instead.",
        ) from exc
    return MessageResponse(message="Instructor deleted.")
