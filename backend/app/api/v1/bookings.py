"""Lesson booking and scheduling endpoints with strict server-side rules and DB conflict guards."""

from __future__ import annotations

import uuid
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal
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
    require_instructor,
    require_school_staff,
    require_student,
)
from app.core.database import get_db
from app.models.base import BookingStatus, InvoiceStatus, PaymentStatus, UserRole
from app.models.booking import Booking
from app.models.course import Course
from app.models.instructor import Instructor
from app.models.payment import Invoice, Payment
from app.models.student import Enrollment, Student
from app.models.vehicle import Vehicle
from app.schemas.booking import (
    BookingAvailabilitySlot,
    BookingCancelRequest,
    BookingCreate,
    BookingFeedbackUpdate,
    BookingRead,
    BookingStatusUpdate,
    BookingUpdate,
    TrialConvertRequest,
)
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.student import EnrollmentRead
from app.services.bookings import (
    ACTIVE_BOOKING_STATUSES,
    BookingConflictError,
    BookingRuleError,
    WEEKDAY_ABBR,
    apply_booking_status_transition,
    cancel_unpaid_extra_lesson_invoice,
    check_booking_conflicts,
    compute_remaining_lessons,
    ensure_utc,
    get_school_tz,
    is_exclusion_violation,
    lock_booking,
    lock_enrollment,
    lock_invoice,
    prepare_new_booking_billing,
    validate_school_hours_and_shift,
)
from app.services.financials import calculate_fee_breakdown
from app.services.payments import generate_doc_number

router = APIRouter(prefix="/bookings", tags=["Bookings"])


@router.get(
    "/availability",
    response_model=list[BookingAvailabilitySlot],
    summary="List open lesson time slots honoring school hours, shifts, gender preference & conflicts",
)
def list_available_slots(
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
    target_date: date = Query(..., alias="date"),
    duration_minutes: int = Query(default=45, ge=15, le=120),
    instructor_gender: str | None = Query(default=None, pattern=r"^(female|male|non_binary|unspecified|any)$"),
    instructor_id: uuid.UUID | None = Query(default=None),
) -> list[BookingAvailabilitySlot]:
    inst_filters = [Instructor.school_id == ctx.school_id, Instructor.is_active.is_(True)]
    if instructor_id is not None:
        inst_filters.append(Instructor.id == instructor_id)
    if instructor_gender and instructor_gender not in ("any", "unspecified"):
        inst_filters.append(Instructor.gender == instructor_gender)

    instructors = db.execute(select(Instructor).where(*inst_filters).order_by(Instructor.full_name)).scalars().all()
    if not instructors:
        return []

    tz = get_school_tz(ctx.school)
    open_hour = int(ctx.school.lesson_open_hour)
    close_hour = int(ctx.school.lesson_close_hour)
    day_start_utc = datetime.combine(target_date, time(open_hour, 0), tzinfo=tz).astimezone(timezone.utc)
    day_end_utc = datetime.combine(target_date, time(close_hour, 0) if close_hour < 24 else time(23, 59), tzinfo=tz).astimezone(timezone.utc)

    existing = db.execute(
        select(Booking).where(
            Booking.school_id == ctx.school_id,
            Booking.status.in_(ACTIVE_BOOKING_STATUSES),
            Booking.scheduled_start < day_end_utc,
            Booking.scheduled_end > day_start_utc,
        )
    ).scalars().all()

    busy_by_inst: dict[uuid.UUID, list[tuple[datetime, datetime]]] = {}
    for b in existing:
        busy_by_inst.setdefault(b.instructor_id, []).append((ensure_utc(b.scheduled_start), ensure_utc(b.scheduled_end)))

    step = timedelta(minutes=duration_minutes)
    slots: list[BookingAvailabilitySlot] = []
    weekday_key = WEEKDAY_ABBR[target_date.weekday()].lower()

    for inst in instructors:
        wh = inst.working_hours if isinstance(inst.working_hours, dict) else {}
        days = wh.get("days")
        if isinstance(days, list) and days and weekday_key not in {str(d).strip()[:3].lower() for d in days}:
            continue
        cursor = datetime.combine(target_date, time(open_hour, 0), tzinfo=tz)
        end_bound = datetime.combine(target_date, time(close_hour, 0) if close_hour < 24 else time(23, 59), tzinfo=tz)
        while cursor + step <= end_bound:
            s_utc = cursor.astimezone(timezone.utc)
            e_utc = (cursor + step).astimezone(timezone.utc)
            try:
                validate_school_hours_and_shift(
                    school=ctx.school,
                    instructor=inst,
                    scheduled_start=s_utc,
                    scheduled_end=e_utc,
                    preferred_instructor_gender=instructor_gender,
                )
                is_busy = any(bs < e_utc and be > s_utc for bs, be in busy_by_inst.get(inst.id, []))
                slots.append(
                    BookingAvailabilitySlot(
                        scheduled_start=s_utc,
                        scheduled_end=e_utc,
                        instructor_id=inst.id,
                        instructor_name=inst.full_name,
                        instructor_gender=inst.gender,
                        available=not is_busy,
                    )
                )
            except BookingRuleError:
                pass
            cursor += step
    return slots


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
    is_trial: bool | None = Query(default=None),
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
    if is_trial is not None:
        filters.append(Booking.is_trial.is_(is_trial))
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
    summary="Schedule a driving lesson (staff for any student; students for themselves only)",
)
def create_booking(
    payload: BookingCreate,
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
) -> BookingRead:
    if ctx.role == UserRole.INSTRUCTOR:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Instructors cannot create bookings directly.",
        )

    if ctx.role == UserRole.STUDENT:
        own_student = get_current_student_record(ctx, db)
        if own_student is None or payload.student_id != own_student.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Students may only book lessons for themselves.",
            )

    student = db.execute(
        select(Student).where(Student.id == payload.student_id, Student.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if student is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")

    instructor = db.execute(
        select(Instructor).where(
            Instructor.id == payload.instructor_id,
            Instructor.school_id == ctx.school_id,
            Instructor.is_active.is_(True),
        )
    ).scalar_one_or_none()
    if instructor is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Active instructor not found.")

    if payload.vehicle_id is not None:
        if not db.execute(
            select(Vehicle.id).where(Vehicle.id == payload.vehicle_id, Vehicle.school_id == ctx.school_id)
        ).first():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vehicle not found.")

    enrollment: Enrollment | None = None
    if payload.enrollment_id is not None:
        stmt = select(Enrollment).where(
            Enrollment.id == payload.enrollment_id,
            Enrollment.student_id == payload.student_id,
            Enrollment.school_id == ctx.school_id,
        )
        if db.bind is not None and db.bind.dialect.name == "postgresql":
            stmt = stmt.with_for_update()
        enrollment = db.execute(stmt).scalar_one_or_none()
        if enrollment is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Enrollment not found for this student.",
            )

    start_utc = ensure_utc(payload.scheduled_start)
    end_utc = ensure_utc(payload.scheduled_end)
    try:
        validate_school_hours_and_shift(
            school=ctx.school,
            instructor=instructor,
            scheduled_start=start_utc,
            scheduled_end=end_utc,
            preferred_instructor_gender=payload.preferred_instructor_gender,
        )
    except BookingRuleError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=exc.detail) from exc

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
        enrollment_id=payload.enrollment_id if not payload.is_trial else None,
        instructor_id=payload.instructor_id,
        vehicle_id=payload.vehicle_id,
        lesson_number=payload.lesson_number,
        scheduled_start=start_utc,
        scheduled_end=end_utc,
        pickup_location=payload.pickup_location,
        is_trial=payload.is_trial,
        preferred_instructor_gender=payload.preferred_instructor_gender,
        instructor_notes=payload.instructor_notes,
        status=BookingStatus.SCHEDULED.value,
    )
    db.add(booking)
    try:
        db.flush()
        prepare_new_booking_billing(db, booking=booking, enrollment=enrollment, school=ctx.school)
        db.commit()
        db.refresh(booking)
    except IntegrityError as exc:
        db.rollback()
        if is_exclusion_violation(exc):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Overlapping booking conflict detected by database constraint.",
            ) from exc
        raise
    return BookingRead.model_validate(booking)


@router.post(
    "/{booking_id}/convert-trial",
    response_model=EnrollmentRead,
    status_code=status.HTTP_201_CREATED,
    summary="Convert a trial lesson into a full course enrollment reusing existing student details",
)
def convert_trial_booking(
    booking_id: uuid.UUID,
    payload: TrialConvertRequest,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> EnrollmentRead:
    booking = lock_booking(db, booking_id, ctx.school_id)
    if booking is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found.")
    if not booking.is_trial:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only trial bookings can be converted through this endpoint.",
        )
    if booking.enrollment_id is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This trial booking has already been converted to an enrollment.",
        )

    course = db.execute(
        select(Course).where(Course.id == payload.course_id, Course.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if course is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")

    inst_id = payload.assigned_instructor_id or booking.instructor_id
    if payload.assigned_instructor_id is not None:
        if not db.execute(
            select(Instructor.id).where(
                Instructor.id == payload.assigned_instructor_id,
                Instructor.school_id == ctx.school_id,
            )
        ).first():
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Assigned instructor not found in this school.",
            )
    agreed_fee = payload.agreed_fee if payload.agreed_fee is not None else course.base_fee
    start = payload.start_date or date.today()
    enrollment = Enrollment(
        school_id=ctx.school_id,
        student_id=booking.student_id,
        course_id=course.id,
        assigned_instructor_id=inst_id,
        start_date=start,
        target_completion_date=start + timedelta(days=course.duration_days),
        agreed_fee=agreed_fee,
        discount_amount=payload.discount_amount,
    )
    db.add(enrollment)
    db.flush()

    if payload.auto_create_invoice:
        bd = calculate_fee_breakdown(
            base_fee=agreed_fee,
            discount_amount=payload.discount_amount,
            gst_rate=ctx.school.default_gst_rate,
        )
        db.add(
            Invoice(
                school_id=ctx.school_id,
                student_id=booking.student_id,
                enrollment_id=enrollment.id,
                invoice_number=generate_doc_number("INV"),
                subtotal=bd.base_fee,
                discount_amount=bd.discount_amount,
                tax_amount=bd.total_tax,
                total_amount=bd.total_payable,
                amount_paid=bd.paid_amount,
                balance_due=bd.total_payable,
                due_date=start + timedelta(days=15),
                gst_rate=bd.gst_rate,
                cgst_amount=bd.cgst_amount,
                sgst_amount=bd.sgst_amount,
                igst_amount=bd.igst_amount,
                govt_fee=bd.govt_fee,
                is_interstate=False,
                status=InvoiceStatus.ISSUED.value if bd.total_payable > 0 else InvoiceStatus.PAID.value,
                notes=f"Course enrollment converted from trial booking {booking.id}",
            )
        )

    booking.enrollment_id = enrollment.id
    db.commit()
    db.refresh(enrollment)
    out = EnrollmentRead.model_validate(enrollment)
    return out.model_copy(
        update={
            "total_lessons": course.total_lessons,
            "remaining_lessons": compute_remaining_lessons(enrollment, course),
        }
    )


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
    summary="Reschedule or update a lesson booking (enforces hours, shifts, conflicts & countdown reversals)",
)
def update_booking(
    booking_id: uuid.UUID,
    payload: BookingUpdate,
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
) -> BookingRead:
    if ctx.role == UserRole.INSTRUCTOR:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Instructors should update status via PATCH /bookings/{id}/status.",
        )

    booking = lock_booking(db, booking_id, ctx.school_id)
    if booking is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found.")

    if ctx.role == UserRole.STUDENT:
        student = get_current_student_record(ctx, db)
        if student is None or booking.student_id != student.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
        forbidden_fields = payload.model_fields_set & {
            "status",
            "instructor_notes",
            "instructor_id",
            "vehicle_id",
            "cancellation_reason",
        }
        if forbidden_fields:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    "Students cannot modify booking status, assigned instructor, vehicle, "
                    "or instructor notes. Use /cancel to cancel or /feedback to submit a rating."
                ),
            )

    new_instructor_id = payload.instructor_id or booking.instructor_id
    new_vehicle_id = payload.vehicle_id if "vehicle_id" in payload.model_fields_set else booking.vehicle_id
    new_start = ensure_utc(payload.scheduled_start or booking.scheduled_start)
    new_end = ensure_utc(payload.scheduled_end or booking.scheduled_end)
    new_pref = (
        payload.preferred_instructor_gender
        if "preferred_instructor_gender" in payload.model_fields_set
        else booking.preferred_instructor_gender
    )
    previous_status = booking.status
    new_status = payload.status.value if payload.status is not None else previous_status

    instructor = db.execute(
        select(Instructor).where(Instructor.id == new_instructor_id, Instructor.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if instructor is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Instructor not found.")

    if new_vehicle_id is not None and new_vehicle_id != booking.vehicle_id:
        if not db.execute(
            select(Vehicle.id).where(Vehicle.id == new_vehicle_id, Vehicle.school_id == ctx.school_id)
        ).first():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vehicle not found.")

    slot_changed = (
        new_instructor_id != booking.instructor_id
        or new_vehicle_id != booking.vehicle_id
        or new_start != ensure_utc(booking.scheduled_start)
        or new_end != ensure_utc(booking.scheduled_end)
        or new_pref != booking.preferred_instructor_gender
    )
    reactivating = (
        previous_status in (BookingStatus.CANCELLED.value, BookingStatus.NO_SHOW.value)
        and new_status in ACTIVE_BOOKING_STATUSES
    )

    if new_status not in (BookingStatus.CANCELLED.value, BookingStatus.NO_SHOW.value) and (
        slot_changed or reactivating
    ):
        try:
            validate_school_hours_and_shift(
                school=ctx.school,
                instructor=instructor,
                scheduled_start=new_start,
                scheduled_end=new_end,
                preferred_instructor_gender=new_pref,
            )
        except BookingRuleError as exc:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=exc.detail) from exc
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

    booking.instructor_id = new_instructor_id
    booking.vehicle_id = new_vehicle_id
    booking.scheduled_start = new_start
    booking.scheduled_end = new_end
    booking.preferred_instructor_gender = new_pref

    if payload.pickup_location is not None:
        booking.pickup_location = payload.pickup_location
    if payload.instructor_notes is not None:
        booking.instructor_notes = payload.instructor_notes
    if payload.cancellation_reason is not None:
        booking.cancellation_reason = payload.cancellation_reason

    apply_booking_status_transition(
        db,
        booking=booking,
        previous_status=previous_status,
        new_status=new_status,
        school=ctx.school,
        actor_user_id=ctx.user.id,
        slot_changed=slot_changed,
    )

    try:
        db.commit()
        db.refresh(booking)
    except IntegrityError as exc:
        db.rollback()
        if is_exclusion_violation(exc):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Overlapping booking conflict detected by database constraint.",
            ) from exc
        raise
    return BookingRead.model_validate(booking)


@router.post(
    "/{booking_id}/cancel",
    response_model=BookingRead,
    summary="Cancel a booking enforcing the school's late-cancellation window (default < 3h counts as 1 lesson)",
)
def cancel_booking(
    booking_id: uuid.UUID,
    payload: BookingCancelRequest,
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
) -> BookingRead:
    booking = lock_booking(db, booking_id, ctx.school_id)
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

    if booking.status == BookingStatus.CANCELLED.value:
        return BookingRead.model_validate(booking)

    if payload.cancellation_reason:
        booking.cancellation_reason = payload.cancellation_reason

    apply_booking_status_transition(
        db,
        booking=booking,
        previous_status=booking.status,
        new_status=BookingStatus.CANCELLED.value,
        school=ctx.school,
        actor_user_id=ctx.user.id,
    )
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
    booking = lock_booking(db, booking_id, ctx.school_id)
    if booking is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found.")

    if ctx.role == UserRole.INSTRUCTOR:
        instructor = get_current_instructor_record(ctx, db)
        if instructor is None or booking.instructor_id != instructor.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    if payload.cancellation_reason is not None:
        booking.cancellation_reason = payload.cancellation_reason
    if payload.instructor_notes is not None:
        booking.instructor_notes = payload.instructor_notes

    apply_booking_status_transition(
        db,
        booking=booking,
        previous_status=booking.status,
        new_status=payload.status.value,
        school=ctx.school,
        actor_user_id=ctx.user.id,
    )

    try:
        db.commit()
        db.refresh(booking)
    except IntegrityError as exc:
        db.rollback()
        if is_exclusion_violation(exc):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Overlapping booking conflict detected by database constraint.",
            ) from exc
        raise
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
    summary="Delete a booking (Management only; consistent lock order booking -> enrollment -> invoice)",
)
def delete_booking(
    booking_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> MessageResponse:
    # Enforce strict acyclic lock order: booking -> enrollment -> invoice.
    booking = lock_booking(db, booking_id, ctx.school_id)
    if booking is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found.")

    enrollment = lock_enrollment(db, booking.enrollment_id)

    if booking.extra_invoice_id is not None:
        inv = lock_invoice(db, booking.extra_invoice_id, ctx.school_id)
        if inv is not None:
            has_non_failed_payments = db.execute(
                select(func.count(Payment.id)).where(
                    Payment.invoice_id == inv.id,
                    Payment.school_id == ctx.school_id,
                    Payment.status != PaymentStatus.FAILED.value,
                )
            ).scalar_one() > 0
            if Decimal(str(inv.amount_paid)) > Decimal("0.00") or has_non_failed_payments:
                db.rollback()
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Cannot delete an extra lesson booking with recorded payments. Cancel it instead.",
                )
            cancel_unpaid_extra_lesson_invoice(
                db,
                booking=booking,
                enrollment=enrollment,
                locked_invoice=inv,
            )

    if booking.lesson_counted and not booking.is_extra_lesson and booking.enrollment_id is not None:
        apply_booking_status_transition(
            db,
            booking=booking,
            previous_status=booking.status,
            new_status=BookingStatus.NO_SHOW.value,
            school=ctx.school,
            actor_user_id=ctx.user.id,
        )
    db.delete(booking)
    db.commit()
    return MessageResponse(message="Booking deleted.")
