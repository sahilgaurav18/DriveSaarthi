"""Lesson booking and scheduling endpoints with conflict detection."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import (
    PaginationParams,
    SchoolContext,
    build_paginated,
    get_current_instructor_record,
    get_current_membership,
    get_current_student_record,
    get_pagination,
    require_instructor,
    require_school_staff,
    require_student,
)
from app.core.database import get_db
from app.models.base import BookingStatus, UserRole
from app.models.booking import Booking
from app.models.instructor import Instructor
from app.models.student import Enrollment, Student
from app.models.vehicle import Vehicle
from app.schemas.booking import (
    BookingCreate,
    BookingFeedbackUpdate,
    BookingRead,
    BookingStatusUpdate,
    BookingUpdate,
)
from app.schemas.common import MessageResponse, PaginatedResponse
from app.services.bookings import BookingConflictError, check_booking_conflicts, ensure_utc

router = APIRouter(prefix="/bookings", tags=["Bookings"])


@router.get(
    "",
    response_model=PaginatedResponse[BookingRead],
    summary="List lesson bookings (scoped by tenant and role)",
)
def list_bookings(
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
    pagination: Annotated[PaginationParams, Depends(get_pagination)],
    booking_status: BookingStatus | None = Query(default=None, alias="status"),
    student_id: uuid.UUID | None = Query(default=None),
    instructor_id: uuid.UUID | None = Query(default=None),
    vehicle_id: uuid.UUID | None = Query(default=None),
    start_from: datetime | None = Query(default=None),
    end_before: datetime | None = Query(default=None),
) -> dict:
    filters = [Booking.school_id == ctx.school_id]

    if ctx.role == UserRole.STUDENT:
        student = get_current_student_record(ctx, db)
        if student is None:
            return build_paginated([], 0, pagination)
        filters.append(Booking.student_id == student.id)
    elif ctx.role == UserRole.INSTRUCTOR:
        instructor = get_current_instructor_record(ctx, db)
        if instructor is None:
            return build_paginated([], 0, pagination)
        filters.append(Booking.instructor_id == instructor.id)
    else:
        if student_id is not None:
            filters.append(Booking.student_id == student_id)
        if instructor_id is not None:
            filters.append(Booking.instructor_id == instructor_id)

    if vehicle_id is not None:
        filters.append(Booking.vehicle_id == vehicle_id)
    if booking_status is not None:
        filters.append(Booking.status == booking_status.value)
    if start_from is not None:
        filters.append(Booking.scheduled_start >= ensure_utc(start_from))
    if end_before is not None:
        filters.append(Booking.scheduled_end <= ensure_utc(end_before))

    total = db.execute(select(func.count(Booking.id)).where(*filters)).scalar_one()
    rows = db.execute(
        select(Booking)
        .where(*filters)
        .order_by(Booking.scheduled_start.asc())
        .offset(pagination.offset)
        .limit(pagination.page_size)
    ).scalars().all()
    return build_paginated([BookingRead.model_validate(b) for b in rows], total, pagination)


@router.post(
    "",
    response_model=BookingRead,
    status_code=status.HTTP_201_CREATED,
    summary="Schedule a new driving lesson with overlap & capacity checks",
)
def create_booking(
    payload: BookingCreate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> BookingRead:
    if not db.execute(
        select(Student.id).where(Student.id == payload.student_id, Student.school_id == ctx.school_id)
    ).first():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")

    if not db.execute(
        select(Instructor.id).where(
            Instructor.id == payload.instructor_id,
            Instructor.school_id == ctx.school_id,
            Instructor.is_active.is_(True),
        )
    ).first():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Active instructor not found.",
        )

    if payload.vehicle_id is not None:
        if not db.execute(
            select(Vehicle.id).where(
                Vehicle.id == payload.vehicle_id,
                Vehicle.school_id == ctx.school_id,
            )
        ).first():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vehicle not found.")

    if payload.enrollment_id is not None:
        if not db.execute(
            select(Enrollment.id).where(
                Enrollment.id == payload.enrollment_id,
                Enrollment.student_id == payload.student_id,
                Enrollment.school_id == ctx.school_id,
            )
        ).first():
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Enrollment not found for this student.",
            )

    start_utc = ensure_utc(payload.scheduled_start)
    end_utc = ensure_utc(payload.scheduled_end)
    try:
        check_booking_conflicts(
            db,
            school_id=ctx.school_id,
            student_id=payload.student_id,
            instructor_id=payload.instructor_id,
            vehicle_id=payload.vehicle_id,
            scheduled_start=start_utc,
            scheduled_end=end_utc,
        )
    except BookingConflictError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=exc.detail) from exc

    booking = Booking(
        school_id=ctx.school_id,
        student_id=payload.student_id,
        enrollment_id=payload.enrollment_id,
        instructor_id=payload.instructor_id,
        vehicle_id=payload.vehicle_id,
        lesson_number=payload.lesson_number,
        scheduled_start=start_utc,
        scheduled_end=end_utc,
        pickup_location=payload.pickup_location,
        instructor_notes=payload.instructor_notes,
        status=BookingStatus.SCHEDULED.value,
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)
    return BookingRead.model_validate(booking)


@router.get(
    "/{booking_id}",
    response_model=BookingRead,
    summary="Get booking details",
)
def get_booking(
    booking_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
) -> BookingRead:
    booking = db.execute(
        select(Booking).where(Booking.id == booking_id, Booking.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if booking is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found.")

    if ctx.role == UserRole.STUDENT:
        student = get_current_student_record(ctx, db)
        if student is None or booking.student_id != student.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
    elif ctx.role == UserRole.INSTRUCTOR:
        instructor = get_current_instructor_record(ctx, db)
        if instructor is None or booking.instructor_id != instructor.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
    return BookingRead.model_validate(booking)


@router.patch(
    "/{booking_id}",
    response_model=BookingRead,
    summary="Reschedule or update a lesson booking",
)
def update_booking(
    booking_id: uuid.UUID,
    payload: BookingUpdate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> BookingRead:
    booking = db.execute(
        select(Booking).where(Booking.id == booking_id, Booking.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if booking is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found.")

    new_instructor_id = payload.instructor_id or booking.instructor_id
    new_vehicle_id = payload.vehicle_id if "vehicle_id" in payload.model_fields_set else booking.vehicle_id
    new_start = ensure_utc(payload.scheduled_start or booking.scheduled_start)
    new_end = ensure_utc(payload.scheduled_end or booking.scheduled_end)
    new_status = payload.status.value if payload.status is not None else booking.status

    if new_status not in (BookingStatus.CANCELLED.value, BookingStatus.NO_SHOW.value):
        try:
            check_booking_conflicts(
                db,
                school_id=ctx.school_id,
                student_id=booking.student_id,
                instructor_id=new_instructor_id,
                vehicle_id=new_vehicle_id,
                scheduled_start=new_start,
                scheduled_end=new_end,
                exclude_booking_id=booking.id,
            )
        except BookingConflictError as exc:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=exc.detail) from exc

    previous_status = booking.status
    booking.instructor_id = new_instructor_id
    booking.vehicle_id = new_vehicle_id
    booking.scheduled_start = new_start
    booking.scheduled_end = new_end
    booking.status = new_status

    if payload.pickup_location is not None:
        booking.pickup_location = payload.pickup_location
    if payload.instructor_notes is not None:
        booking.instructor_notes = payload.instructor_notes
    if payload.cancellation_reason is not None:
        booking.cancellation_reason = payload.cancellation_reason
    if new_status == BookingStatus.CANCELLED.value and previous_status != BookingStatus.CANCELLED.value:
        booking.cancelled_by_id = ctx.user.id

    if (
        previous_status != BookingStatus.COMPLETED.value
        and new_status == BookingStatus.COMPLETED.value
        and booking.enrollment_id is not None
    ):
        enrollment = db.get(Enrollment, booking.enrollment_id)
        if enrollment is not None:
            enrollment.completed_lessons += 1

    db.commit()
    db.refresh(booking)
    return BookingRead.model_validate(booking)


@router.patch(
    "/{booking_id}/status",
    response_model=BookingRead,
    summary="Update lesson booking status (Instructor or Management)",
)
def update_booking_status(
    booking_id: uuid.UUID,
    payload: BookingStatusUpdate,
    ctx: Annotated[SchoolContext, Depends(require_instructor)],
    db: Annotated[Session, Depends(get_db)],
) -> BookingRead:
    booking = db.execute(
        select(Booking).where(Booking.id == booking_id, Booking.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if booking is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found.")

    if ctx.role == UserRole.INSTRUCTOR:
        instructor = get_current_instructor_record(ctx, db)
        if instructor is None or booking.instructor_id != instructor.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    previous_status = booking.status
    booking.status = payload.status.value
    if payload.cancellation_reason is not None:
        booking.cancellation_reason = payload.cancellation_reason
    if payload.instructor_notes is not None:
        booking.instructor_notes = payload.instructor_notes
    if payload.status == BookingStatus.CANCELLED and previous_status != BookingStatus.CANCELLED.value:
        booking.cancelled_by_id = ctx.user.id

    if (
        previous_status != BookingStatus.COMPLETED.value
        and payload.status == BookingStatus.COMPLETED
        and booking.enrollment_id is not None
    ):
        enrollment = db.get(Enrollment, booking.enrollment_id)
        if enrollment is not None:
            enrollment.completed_lessons += 1

    db.commit()
    db.refresh(booking)
    return BookingRead.model_validate(booking)


@router.patch(
    "/{booking_id}/feedback",
    response_model=BookingRead,
    summary="Submit student feedback and rating for a completed lesson",
)
def submit_booking_feedback(
    booking_id: uuid.UUID,
    payload: BookingFeedbackUpdate,
    ctx: Annotated[SchoolContext, Depends(require_student)],
    db: Annotated[Session, Depends(get_db)],
) -> BookingRead:
    student = get_current_student_record(ctx, db)
    if student is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student profile not found.")
    booking = db.execute(
        select(Booking).where(
            Booking.id == booking_id,
            Booking.school_id == ctx.school_id,
            Booking.student_id == student.id,
        )
    ).scalar_one_or_none()
    if booking is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found.")
    if booking.status != BookingStatus.COMPLETED.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Feedback can only be submitted for completed lessons.",
        )

    booking.student_feedback = payload.student_feedback
    booking.rating = payload.rating
    db.commit()
    db.refresh(booking)
    return BookingRead.model_validate(booking)


@router.delete(
    "/{booking_id}",
    response_model=MessageResponse,
    summary="Delete a booking (Management only)",
)
def delete_booking(
    booking_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> MessageResponse:
    booking = db.execute(
        select(Booking).where(Booking.id == booking_id, Booking.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if booking is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found.")
    db.delete(booking)
    db.commit()
    return MessageResponse(message="Booking deleted.")
