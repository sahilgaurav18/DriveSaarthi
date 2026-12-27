"""Student registration, admission, deactivation, and course enrollment endpoints."""

from __future__ import annotations

import uuid
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import (
    PaginationParams,
    SchoolContext,
    build_paginated,
    get_current_user,
    get_current_instructor_record,
    get_current_membership,
    get_pagination,
    require_instructor,
    require_school_staff,
)
from app.core.database import get_db, handle_integrity_error
from app.models.base import (
    BookingStatus,
    EnrollmentStatus,
    InvoiceStatus,
    NotificationCategory,
    NotificationChannel,
    NotificationStatus,
    SkillStatus,
    StudentStatus,
    UserRole,
    utcnow,
)
from app.models.booking import Booking
from app.models.course import Course
from app.models.instructor import Instructor
from app.models.licence import LicenceApplication
from app.models.notification import Notification
from app.models.payment import Invoice, Payment
from app.models.progress import LessonProgress
from app.models.school import SchoolMember
from app.models.student import Enrollment, Student, StudentAdmissionEvent
from app.models.user import User
from app.models.vehicle import Vehicle
from app.schemas.booking import BookingRead
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.file import SignedUrlResponse
from app.schemas.licence import LicenceApplicationRead
from app.schemas.notification import NotificationRead
from app.schemas.payment import InvoiceRead, PaymentRead
from app.schemas.progress import LessonProgressRead, StudentProgressSummary
from app.schemas.student import (
    EnrollmentCreate,
    EnrollmentRead,
    EnrollmentSignatureRequest,
    EnrollmentSignatureUploadResponse,
    EnrollmentUpdate,
)
from app.schemas.student_lifecycle import StudentCreate, StudentRead, StudentUpdate
from app.schemas.student_portal import (
    StudentActivityItem,
    StudentBookingDetail,
    StudentCertificateItem,
    StudentCourseSummary,
    StudentDashboardStats,
    StudentEnrollmentOverview,
    StudentInstructorSummary,
    StudentOrderRequest,
    StudentOrderResponse,
    StudentPaymentReceiptResponse,
    StudentPaymentSummary,
    StudentPortalOverview,
    StudentSchoolSummary,
)
from app.schemas.enquiry import StudentAdmissionUpdate
from app.services.bookings import compute_remaining_lessons
from app.services.financials import calculate_fee_breakdown
from app.services.notifications import create_notification
from app.services.payments import generate_doc_number
from app.services.supabase_auth import (
    SupabaseAuthError,
    SupabaseAuthService,
    get_supabase_auth_service,
)
from app.services.storage import (
    StorageServiceError,
    SupabaseStorageService,
    assert_path_belongs_to_school,
    get_storage_service,
)

router = APIRouter(prefix="/students", tags=["Students"])

_STUDENT_STATUS_TRANSITIONS: dict[str, set[str]] = {
    StudentStatus.INQUIRY.value: {
        StudentStatus.INQUIRY.value,
        StudentStatus.ON_HOLD.value,
        StudentStatus.ACTIVE.value,
        StudentStatus.DROPPED.value,
    },
    StudentStatus.ON_HOLD.value: {
        StudentStatus.ON_HOLD.value,
        StudentStatus.ACTIVE.value,
        StudentStatus.DROPPED.value,
    },
    StudentStatus.ACTIVE.value: {
        StudentStatus.ACTIVE.value,
        StudentStatus.ON_HOLD.value,
        StudentStatus.COMPLETED.value,
        StudentStatus.DROPPED.value,
    },
    StudentStatus.COMPLETED.value: {StudentStatus.COMPLETED.value},
    StudentStatus.DROPPED.value: {StudentStatus.DROPPED.value},
}


def _instructor_assigned_student_ids(
    db: Session,
    school_id: uuid.UUID,
    instructor_id: uuid.UUID,
) -> set[uuid.UUID]:
    """Return student UUIDs assigned to this instructor via enrollments or bookings."""
    enrolled_ids = db.execute(
        select(Enrollment.student_id).where(
            Enrollment.school_id == school_id,
            Enrollment.assigned_instructor_id == instructor_id,
        )
    ).scalars().all()
    booked_ids = db.execute(
        select(Booking.student_id).where(
            Booking.school_id == school_id,
            Booking.instructor_id == instructor_id,
        )
    ).scalars().all()
    return set(enrolled_ids) | set(booked_ids)


def _check_student_access(ctx: SchoolContext, db: Session, student: Student) -> None:
    if ctx.role == UserRole.STUDENT and student.user_id != ctx.user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Students may only access their own record.",
        )
    if ctx.role == UserRole.INSTRUCTOR:
        instructor = get_current_instructor_record(ctx, db)
        if instructor is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Instructor profile is not linked to your account.",
            )
        allowed_ids = _instructor_assigned_student_ids(db, ctx.school_id, instructor.id)
        if student.id not in allowed_ids:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Instructors may only access their assigned students.",
            )


def _batch_to_student_reads(db: Session, students: list[Student]) -> list[StudentRead]:
    """Batch-load latest enrollment + course summary for many students in 1 query (no N+1)."""
    if not students:
        return []
    student_ids = [s.id for s in students]
    school_ids = {s.school_id for s in students}
    enr_rows = db.execute(
        select(Enrollment, Course)
        .join(Course, Course.id == Enrollment.course_id)
        .where(
            Enrollment.student_id.in_(student_ids),
            Enrollment.school_id.in_(school_ids),
        )
        .order_by(Enrollment.enrolled_at.desc())
    ).all()
    latest_by_student: dict[uuid.UUID, tuple[Enrollment, Course]] = {}
    for enrollment, course in enr_rows:
        if enrollment.student_id not in latest_by_student:
            latest_by_student[enrollment.student_id] = (enrollment, course)

    results: list[StudentRead] = []
    for student in students:
        base = StudentRead.model_validate(student)
        pair = latest_by_student.get(student.id)
        if pair is None:
            results.append(base)
            continue
        enrollment, course = pair
        results.append(
            base.model_copy(
                update={
                    "enrollment_id": enrollment.id,
                    "course_id": enrollment.course_id,
                    "course_name": course.name,
                    "assigned_instructor_id": enrollment.assigned_instructor_id,
                    "agreed_fee": enrollment.agreed_fee,
                    "completed_lessons": enrollment.completed_lessons,
                    "lesson_balance_adjusted": enrollment.lesson_balance_adjusted,
                    "extra_lessons_charged": enrollment.extra_lessons_charged,
                    "total_lessons": course.total_lessons,
                    "remaining_lessons": compute_remaining_lessons(enrollment, course),
                    "signature_document_path": enrollment.signature_document_path,
                    "signed_at": enrollment.signed_at,
                }
            )
        )
    return results


def _to_student_read(db: Session, student: Student) -> StudentRead:
    """Attach the student's latest enrollment/course/instructor summary (no schema change)."""
    return _batch_to_student_reads(db, [student])[0]


def _to_enrollment_read(db: Session, enrollment: Enrollment) -> EnrollmentRead:
    course = db.get(Course, enrollment.course_id)
    base = EnrollmentRead.model_validate(enrollment)
    return base.model_copy(
        update={
            "total_lessons": course.total_lessons if course else 0,
            "remaining_lessons": compute_remaining_lessons(enrollment, course),
        }
    )


def _sync_student_membership(db: Session, student: Student) -> None:
    """Deactivate linked SchoolMember when a student is dropped; reactivate when active."""
    if student.user_id is None:
        return
    member = db.execute(
        select(SchoolMember).where(
            SchoolMember.school_id == student.school_id,
            SchoolMember.user_id == student.user_id,
            SchoolMember.role == UserRole.STUDENT.value,
        )
    ).scalar_one_or_none()
    if member is not None:
        member.is_active = (
            student.status == StudentStatus.ACTIVE.value
            and student.admission_status == "admitted"
        )


@router.get(
    "",
    response_model=PaginatedResponse[StudentRead],
    summary="List students in the current driving school (instructors see assigned only)",
)
def list_students(
    ctx: Annotated[SchoolContext, Depends(require_instructor)],
    db: Annotated[Session, Depends(get_db)],
    pagination: Annotated[PaginationParams, Depends(get_pagination)],
    student_status: StudentStatus | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None, max_length=100),
) -> dict:
    filters = [Student.school_id == ctx.school_id]

    if ctx.role == UserRole.INSTRUCTOR:
        instructor = get_current_instructor_record(ctx, db)
        if instructor is None:
            return build_paginated([], 0, pagination)
        assigned_ids = _instructor_assigned_student_ids(db, ctx.school_id, instructor.id)
        if not assigned_ids:
            return build_paginated([], 0, pagination)
        filters.append(Student.id.in_(assigned_ids))

    if student_status is not None:
        filters.append(Student.status == student_status.value)
    if search:
        pattern = f"%{search.strip()}%"
        filters.append(
            or_(
                Student.full_name.ilike(pattern),
                Student.phone.ilike(pattern),
                Student.admission_number.ilike(pattern),
            )
        )

    total = db.execute(select(func.count(Student.id)).where(*filters)).scalar_one()
    rows = db.execute(
        select(Student)
        .where(*filters)
        .order_by(Student.created_at.desc())
        .offset(pagination.offset)
        .limit(pagination.page_size)
    ).scalars().all()
    return build_paginated(_batch_to_student_reads(db, list(rows)), total, pagination)


@router.get(
    "/my-admissions",
    response_model=list[StudentRead],
    summary="List admissions linked to the authenticated student's account",
)
def list_my_admissions(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> list[StudentRead]:
    if current_user.registration_role != UserRole.STUDENT.value and db.execute(
        select(SchoolMember.id).where(
            SchoolMember.user_id == current_user.id,
            SchoolMember.role == UserRole.STUDENT.value,
        )
    ).first() is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Student account required.")
    students = db.execute(
        select(Student)
        .where(Student.user_id == current_user.id)
        .order_by(Student.created_at.desc())
    ).scalars().all()
    return _batch_to_student_reads(db, list(students))


@router.post(
    "",
    response_model=StudentRead,
    status_code=status.HTTP_201_CREATED,
    summary="Register and admit a new student",
)
def create_student(
    payload: StudentCreate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> StudentRead:
    if payload.user_id is not None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=(
                "Create the admission without an account link. "
                "Link a registered student only after email verification."
            ),
        )
    admission_no = (payload.admission_number or generate_doc_number("ADM")).upper()
    student = Student(
        school_id=ctx.school_id,
        admission_number=admission_no,
        full_name=payload.full_name,
        email=str(payload.email).lower() if payload.email else None,
        phone=payload.phone,
        date_of_birth=payload.date_of_birth,
        gender=payload.gender,
        blood_group=payload.blood_group,
        guardian_name=payload.guardian_name,
        emergency_contact_name=payload.emergency_contact_name,
        emergency_contact_phone=payload.emergency_contact_phone,
        address=payload.address,
        city=payload.city,
        state=payload.state,
        pincode=payload.pincode,
        id_proof_type=payload.id_proof_type,
        id_proof_number=payload.id_proof_number,
        id_proof_document_path=payload.id_proof_document_path,
        photo_path=payload.photo_path,
        admission_date=payload.admission_date or date.today(),
        admission_status="admission_processing",
        batch_name=payload.batch_name,
        section=payload.section,
        status=payload.status,
        notes=payload.notes,
    )
    db.add(student)
    try:
        db.flush()
        db.add(
            StudentAdmissionEvent(
                school_id=ctx.school_id,
                student_id=student.id,
                actor_user_id=ctx.user.id,
                from_status="none",
                to_status=student.admission_status,
                note="Student admission record created.",
            )
        )
        db.commit()
        db.refresh(student)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=handle_integrity_error(exc),
        ) from exc
    return _to_student_read(db, student)


@router.get(
    "/me",
    response_model=StudentRead,
    summary="Get the current authenticated student's own profile",
)
def get_my_student_profile(
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
) -> StudentRead:
    if ctx.role != UserRole.STUDENT:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Student role required.")
    student = db.execute(
        select(Student).where(Student.school_id == ctx.school_id, Student.user_id == ctx.user.id)
    ).scalar_one_or_none()
    if student is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student profile is not linked to this account.")
    return _to_student_read(db, student)


def _require_current_student(ctx: SchoolContext, db: Session) -> Student:
    if ctx.role != UserRole.STUDENT:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Student role required.")
    student = db.execute(
        select(Student).where(Student.school_id == ctx.school_id, Student.user_id == ctx.user.id)
    ).scalar_one_or_none()
    if student is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Student profile is not linked to this account.",
        )
    return student


def _student_school_summary(ctx: SchoolContext) -> StudentSchoolSummary:
    school = ctx.school
    return StudentSchoolSummary(
        id=school.id,
        name=school.name,
        slug=school.slug,
        city=school.city,
        address=school.address,
        phone=school.phone,
        email=school.email,
        lesson_open_hour=school.lesson_open_hour,
        lesson_close_hour=school.lesson_close_hour,
        operating_timezone=school.operating_timezone,
        default_gst_rate=school.default_gst_rate,
    )


def _student_notify_once(
    db: Session,
    *,
    school_id: uuid.UUID,
    recipient_user_id: uuid.UUID | None,
    student_id: uuid.UUID | None,
    category: NotificationCategory,
    title: str,
    message: str,
    metadata_json: dict | None = None,
) -> None:
    if recipient_user_id is None and student_id is None:
        return
    filters = [
        Notification.school_id == school_id,
        Notification.category == category.value,
        Notification.title == title,
        Notification.message == message,
    ]
    if recipient_user_id is not None:
        filters.append(Notification.recipient_user_id == recipient_user_id)
    if student_id is not None:
        filters.append(Notification.student_id == student_id)
    if db.execute(select(Notification.id).where(*filters).limit(1)).first() is not None:
        return
    create_notification(
        db,
        school_id=school_id,
        recipient_user_id=recipient_user_id,
        student_id=student_id,
        channel=NotificationChannel.IN_APP,
        category=category,
        title=title,
        message=message,
        metadata_json=metadata_json,
    )


def _build_student_enrollment_overview(
    *,
    enrollment: Enrollment,
    course: Course,
    instructor: Instructor | None,
    instructor_course_names: dict[uuid.UUID, list[str]],
    instructor_vehicle_labels: dict[uuid.UUID, str],
    instructor_next_class: dict[uuid.UUID, datetime],
    invoice: Invoice | None,
    next_booking: Booking | None,
) -> StudentEnrollmentOverview:
    total_lessons = course.total_lessons or 0
    remaining = compute_remaining_lessons(enrollment, course)
    completed = enrollment.completed_lessons or 0
    if enrollment.status == EnrollmentStatus.COMPLETED.value:
        progress_percent = 100
    elif total_lessons > 0:
        progress_percent = min(100, max(0, round((completed / total_lessons) * 100)))
    else:
        progress_percent = 0

    inv_total = Decimal(str(invoice.total_amount)) if invoice is not None else Decimal("0.00")
    inv_paid = Decimal(str(invoice.amount_paid)) if invoice is not None else Decimal("0.00")
    inv_balance = Decimal(str(invoice.balance_due)) if invoice is not None else Decimal("0.00")

    if invoice is None:
        payment_status = "waived" if Decimal(str(enrollment.agreed_fee)) <= Decimal("0.00") else "unpaid"
    elif invoice.status == InvoiceStatus.PAID.value or inv_balance <= Decimal("0.00"):
        payment_status = "paid"
    elif inv_paid > Decimal("0.00"):
        payment_status = "partially_paid"
    else:
        payment_status = "unpaid"

    if enrollment.status == EnrollmentStatus.CANCELLED.value:
        display_status = "cancelled"
    elif enrollment.status == EnrollmentStatus.COMPLETED.value:
        display_status = "completed"
    elif enrollment.status == EnrollmentStatus.PAUSED.value:
        if invoice is not None and inv_balance > Decimal("0.00"):
            display_status = "pending_payment"
        else:
            display_status = "enrollment_pending"
    elif completed > 0:
        display_status = "in_progress"
    else:
        display_status = "active"

    instructor_summary = None
    if instructor is not None:
        instructor_summary = StudentInstructorSummary(
            id=instructor.id,
            full_name=instructor.full_name,
            gender=instructor.gender,
            phone=instructor.phone,
            email=instructor.email,
            specializations=instructor.specializations,
            working_hours=instructor.working_hours,
            is_active=instructor.is_active,
            assigned_course_names=instructor_course_names.get(instructor.id, []),
            vehicle_label=instructor_vehicle_labels.get(instructor.id),
            next_class_at=instructor_next_class.get(instructor.id),
        )

    return StudentEnrollmentOverview(
        id=enrollment.id,
        school_id=enrollment.school_id,
        student_id=enrollment.student_id,
        course_id=course.id,
        course=StudentCourseSummary(
            id=course.id,
            name=course.name,
            code=course.code,
            description=course.description,
            vehicle_category=course.vehicle_category,
            duration_days=course.duration_days,
            total_lessons=course.total_lessons,
            lesson_duration_minutes=course.lesson_duration_minutes,
            base_fee=course.base_fee,
            includes_licence_assistance=course.includes_licence_assistance,
            syllabus=course.syllabus,
            is_active=course.is_active,
        ),
        assigned_instructor_id=enrollment.assigned_instructor_id,
        instructor=instructor_summary,
        enrolled_at=enrollment.enrolled_at,
        start_date=enrollment.start_date,
        target_completion_date=enrollment.target_completion_date,
        agreed_fee=enrollment.agreed_fee,
        discount_amount=enrollment.discount_amount,
        completed_lessons=completed,
        lesson_balance_adjusted=enrollment.lesson_balance_adjusted,
        extra_lessons_charged=enrollment.extra_lessons_charged,
        total_lessons=total_lessons,
        remaining_lessons=remaining,
        progress_percent=progress_percent,
        status=enrollment.status,
        display_status=display_status,
        payment_status=payment_status,
        invoice_id=invoice.id if invoice is not None else None,
        invoice_number=invoice.invoice_number if invoice is not None else None,
        invoice_total=inv_total,
        amount_paid=inv_paid,
        balance_due=inv_balance,
        signature_document_path=enrollment.signature_document_path,
        signed_at=enrollment.signed_at,
        next_booking=BookingRead.model_validate(next_booking) if next_booking is not None else None,
    )


def _assemble_student_portal_data(
    ctx: SchoolContext,
    db: Session,
    student: Student,
) -> StudentPortalOverview:
    now = utcnow()
    school_summary = _student_school_summary(ctx)

    enrollment_rows = db.execute(
        select(Enrollment, Course)
        .join(Course, Course.id == Enrollment.course_id)
        .where(
            Enrollment.school_id == ctx.school_id,
            Enrollment.student_id == student.id,
        )
        .order_by(Enrollment.enrolled_at.desc())
    ).all()

    bookings = db.execute(
        select(Booking)
        .where(
            Booking.school_id == ctx.school_id,
            Booking.student_id == student.id,
        )
        .order_by(Booking.scheduled_start.desc())
    ).scalars().all()

    invoices = db.execute(
        select(Invoice)
        .where(
            Invoice.school_id == ctx.school_id,
            Invoice.student_id == student.id,
        )
        .order_by(Invoice.created_at.desc())
    ).scalars().all()

    payments = db.execute(
        select(Payment)
        .where(
            Payment.school_id == ctx.school_id,
            Payment.student_id == student.id,
        )
        .order_by(Payment.paid_at.desc())
    ).scalars().all()

    evaluations = db.execute(
        select(LessonProgress)
        .where(
            LessonProgress.school_id == ctx.school_id,
            LessonProgress.student_id == student.id,
        )
        .order_by(LessonProgress.evaluated_at.desc())
    ).scalars().all()

    licences = db.execute(
        select(LicenceApplication)
        .where(
            LicenceApplication.school_id == ctx.school_id,
            LicenceApplication.student_id == student.id,
        )
        .order_by(LicenceApplication.created_at.desc())
    ).scalars().all()

    notifications = db.execute(
        select(Notification)
        .where(
            Notification.school_id == ctx.school_id,
            or_(
                Notification.recipient_user_id == ctx.user.id,
                Notification.student_id == student.id,
            ),
        )
        .order_by(Notification.created_at.desc())
        .limit(30)
    ).scalars().all()

    admission_events = db.execute(
        select(StudentAdmissionEvent)
        .where(
            StudentAdmissionEvent.school_id == ctx.school_id,
            StudentAdmissionEvent.student_id == student.id,
        )
        .order_by(StudentAdmissionEvent.created_at.desc())
        .limit(20)
    ).scalars().all()

    # Load only instructors assigned to this student's enrollments or bookings.
    inst_ids = {
        e.assigned_instructor_id for e, _ in enrollment_rows if e.assigned_instructor_id is not None
    } | {b.instructor_id for b in bookings if b.instructor_id is not None}
    instructors_by_id: dict[uuid.UUID, Instructor] = {}
    if inst_ids:
        inst_rows = db.execute(
            select(Instructor).where(
                Instructor.school_id == ctx.school_id,
                Instructor.id.in_(inst_ids),
            )
        ).scalars().all()
        instructors_by_id = {i.id: i for i in inst_rows}

    # Load vehicles strictly from existing bookings (safe against DB revision 0008 without assigned_instructor_id column).
    vehicle_ids = {b.vehicle_id for b in bookings if b.vehicle_id is not None}
    vehicles_by_id: dict[uuid.UUID, tuple[str, str, str]] = {}
    if vehicle_ids:
        veh_rows = db.execute(
            select(Vehicle.id, Vehicle.make, Vehicle.model, Vehicle.registration_number).where(
                Vehicle.school_id == ctx.school_id,
                Vehicle.id.in_(vehicle_ids),
            )
        ).all()
        vehicles_by_id = {
            v.id: (v.make, v.model, v.registration_number) for v in veh_rows
        }

    course_by_enrollment_id = {e.id: c.name for e, c in enrollment_rows}
    instructor_course_names: dict[uuid.UUID, list[str]] = {}
    for e, c in enrollment_rows:
        if e.assigned_instructor_id is not None:
            names = instructor_course_names.setdefault(e.assigned_instructor_id, [])
            if c.name not in names:
                names.append(c.name)

    instructor_vehicle_labels: dict[uuid.UUID, str] = {}
    instructor_next_class: dict[uuid.UUID, datetime] = {}
    next_booking_by_enrollment: dict[uuid.UUID, Booking] = {}

    def _booking_start_utc(b: Booking) -> datetime:
        dt = b.scheduled_start
        return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)

    active_future_bookings = sorted(
        [
            b
            for b in bookings
            if b.status in (
                BookingStatus.SCHEDULED.value,
                BookingStatus.CONFIRMED.value,
                BookingStatus.IN_PROGRESS.value,
            )
            and _booking_start_utc(b) >= now - timedelta(hours=1)
        ],
        key=_booking_start_utc,
    )
    for b in active_future_bookings:
        if b.enrollment_id is not None and b.enrollment_id not in next_booking_by_enrollment:
            next_booking_by_enrollment[b.enrollment_id] = b
        if b.instructor_id not in instructor_next_class:
            instructor_next_class[b.instructor_id] = _booking_start_utc(b)
    for b in bookings:
        if b.vehicle_id is not None and b.instructor_id not in instructor_vehicle_labels:
            veh = vehicles_by_id.get(b.vehicle_id)
            if veh:
                instructor_vehicle_labels[b.instructor_id] = f"{veh[0]} {veh[1]} ({veh[2]})"

    # Latest non-cancelled invoice per enrollment (prefer open/unpaid if any).
    invoice_by_enrollment: dict[uuid.UUID, Invoice] = {}
    for inv in invoices:
        if inv.enrollment_id is None or inv.status == InvoiceStatus.CANCELLED.value:
            continue
        existing = invoice_by_enrollment.get(inv.enrollment_id)
        if existing is None:
            invoice_by_enrollment[inv.enrollment_id] = inv
        elif existing.status == InvoiceStatus.PAID.value and inv.status != InvoiceStatus.PAID.value:
            invoice_by_enrollment[inv.enrollment_id] = inv

    enrollment_overviews = [
        _build_student_enrollment_overview(
            enrollment=e,
            course=c,
            instructor=instructors_by_id.get(e.assigned_instructor_id) if e.assigned_instructor_id else None,
            instructor_course_names=instructor_course_names,
            instructor_vehicle_labels=instructor_vehicle_labels,
            instructor_next_class=instructor_next_class,
            invoice=invoice_by_enrollment.get(e.id),
            next_booking=next_booking_by_enrollment.get(e.id),
        )
        for e, c in enrollment_rows
    ]

    instructor_summaries = [
        StudentInstructorSummary(
            id=inst.id,
            full_name=inst.full_name,
            gender=inst.gender,
            phone=inst.phone,
            email=inst.email,
            specializations=inst.specializations,
            working_hours=inst.working_hours,
            is_active=inst.is_active,
            assigned_course_names=instructor_course_names.get(inst.id, []),
            vehicle_label=instructor_vehicle_labels.get(inst.id),
            next_class_at=instructor_next_class.get(inst.id),
        )
        for inst in sorted(instructors_by_id.values(), key=lambda x: x.full_name.lower())
    ]

    def _to_booking_detail(b: Booking) -> StudentBookingDetail:
        base = BookingRead.model_validate(b)
        veh = vehicles_by_id.get(b.vehicle_id) if b.vehicle_id else None
        inst = instructors_by_id.get(b.instructor_id)
        return StudentBookingDetail(
            **base.model_dump(),
            course_name=course_by_enrollment_id.get(b.enrollment_id) if b.enrollment_id else None,
            instructor_name=inst.full_name if inst else None,
            vehicle_label=f"{veh[0]} {veh[1]} ({veh[2]})" if veh else None,
        )

    upcoming_details = [_to_booking_detail(b) for b in active_future_bookings[:12]]
    recent_details = [_to_booking_detail(b) for b in bookings[:20]]

    # Authoritative payment summary (exclude cancelled invoices).
    active_invoices = [inv for inv in invoices if inv.status != InvoiceStatus.CANCELLED.value]
    today = date.today()
    total_billed = sum((Decimal(str(i.total_amount)) for i in active_invoices), Decimal("0.00"))
    total_paid = sum((Decimal(str(i.amount_paid)) for i in active_invoices), Decimal("0.00"))
    outstanding = sum((Decimal(str(i.balance_due)) for i in active_invoices), Decimal("0.00"))
    overdue = sum(
        (
            Decimal(str(i.balance_due))
            for i in active_invoices
            if Decimal(str(i.balance_due)) > Decimal("0.00")
            and (i.status == InvoiceStatus.OVERDUE.value or (i.due_date is not None and i.due_date < today))
        ),
        Decimal("0.00"),
    )
    pending_invoices_count = sum(
        1 for i in active_invoices if Decimal(str(i.balance_due)) > Decimal("0.00")
    )
    payment_summary = StudentPaymentSummary(
        total_billed=total_billed,
        total_paid=total_paid,
        outstanding_balance=outstanding,
        overdue_amount=overdue,
        pending_invoices_count=pending_invoices_count,
    )

    # Real progress summary
    scores = [e.score for e in evaluations if e.score is not None]
    avg_score = round(sum(scores) / len(scores), 1) if scores else 0.0
    total_completed_lessons = sum((e.completed_lessons or 0) for e, _ in enrollment_rows if e.status != EnrollmentStatus.CANCELLED.value)
    total_enrolled_lessons = sum((c.total_lessons or 0) for e, c in enrollment_rows if e.status != EnrollmentStatus.CANCELLED.value)
    completion_pct = round((total_completed_lessons / total_enrolled_lessons) * 100, 1) if total_enrolled_lessons > 0 else 0.0
    progress_summary = StudentProgressSummary(
        student_id=student.id,
        total_evaluations=len(evaluations),
        average_score=avg_score,
        mastered_skills=sum(1 for e in evaluations if e.status == SkillStatus.MASTERED.value),
        competent_skills=sum(1 for e in evaluations if e.status == SkillStatus.COMPETENT.value),
        practicing_skills=sum(1 for e in evaluations if e.status == SkillStatus.PRACTICING.value),
        not_started_skills=sum(1 for e in evaluations if e.status == SkillStatus.NOT_STARTED.value),
        completed_lessons=total_completed_lessons,
        total_enrolled_lessons=total_enrolled_lessons,
        completion_percentage=completion_pct,
        evaluations=[LessonProgressRead.model_validate(e) for e in evaluations],
    )

    # Real attendance rate (completed vs no_show)
    completed_classes = sum(1 for b in bookings if b.status == BookingStatus.COMPLETED.value)
    missed_classes = sum(1 for b in bookings if b.status == BookingStatus.NO_SHOW.value)
    attendance_denom = completed_classes + missed_classes
    attendance_rate = round((completed_classes / attendance_denom) * 100, 1) if attendance_denom > 0 else None

    # Certificates derived strictly from real completed enrollments
    certificates: list[StudentCertificateItem] = []
    for e, c in enrollment_rows:
        if e.status != EnrollmentStatus.COMPLETED.value:
            continue
        inst = instructors_by_id.get(e.assigned_instructor_id) if e.assigned_instructor_id else None
        enr_scores = [ev.score for ev in evaluations if ev.enrollment_id == e.id and ev.score is not None]
        enr_avg = (
            Decimal(str(round(sum(enr_scores) / len(enr_scores), 1)))
            if enr_scores
            else (Decimal(str(avg_score)) if scores else None)
        )
        completed_on = e.updated_at.date() if getattr(e, "updated_at", None) else e.target_completion_date
        certificates.append(
            StudentCertificateItem(
                certificate_code=f"DS-{c.code}-{str(e.id)[:8].upper()}",
                enrollment_id=e.id,
                student_id=student.id,
                student_name=student.full_name,
                admission_number=student.admission_number,
                school_name=ctx.school.name,
                school_city=ctx.school.city,
                course_id=c.id,
                course_name=c.name,
                course_code=c.code,
                vehicle_category=c.vehicle_category,
                instructor_name=inst.full_name if inst else None,
                total_lessons=c.total_lessons,
                completed_lessons=e.completed_lessons,
                start_date=e.start_date,
                completed_on=completed_on,
                average_score=enr_avg,
            )
        )

    non_cancelled_enr = [e for e in enrollment_overviews if e.display_status != "cancelled"]
    if non_cancelled_enr:
        overall_progress = round(
            sum(e.progress_percent for e in non_cancelled_enr) / len(non_cancelled_enr)
        )
    else:
        overall_progress = 0

    unread_notifications = sum(
        1 for n in notifications if n.status != NotificationStatus.READ.value
    )

    stats = StudentDashboardStats(
        total_enrolled_courses=len(non_cancelled_enr),
        active_courses=sum(1 for e in enrollment_overviews if e.display_status in ("active", "in_progress")),
        completed_courses=sum(1 for e in enrollment_overviews if e.display_status == "completed"),
        pending_courses=sum(
            1 for e in enrollment_overviews if e.display_status in ("pending_payment", "enrollment_pending")
        ),
        upcoming_classes=len(active_future_bookings),
        completed_classes=completed_classes,
        missed_classes=missed_classes,
        attendance_rate=attendance_rate,
        pending_payments_amount=outstanding,
        overall_learning_progress=overall_progress,
        certificates_earned=len(certificates),
        unread_notifications=unread_notifications,
    )

    # Real recent activities timeline
    activities: list[StudentActivityItem] = []
    for e, c in enrollment_rows[:6]:
        activities.append(
            StudentActivityItem(
                id=f"enr-{e.id}",
                category="enrollment",
                title=f"Enrolled in {c.name}",
                description=f"Enrollment status: {e.status.replace('_', ' ').title()}",
                timestamp=e.enrolled_at,
                status=e.status,
            )
        )
    for p in payments[:6]:
        activities.append(
            StudentActivityItem(
                id=f"pay-{p.id}",
                category="payment",
                title=f"Payment ₹{p.amount:,.2f} ({p.method.upper()})",
                description=f"Receipt {p.receipt_number} • {p.status.title()}",
                timestamp=p.paid_at,
                status=p.status,
            )
        )
    for b in bookings[:6]:
        inst_name = instructors_by_id[b.instructor_id].full_name if b.instructor_id in instructors_by_id else "Instructor"
        activities.append(
            StudentActivityItem(
                id=f"bkg-{b.id}",
                category="booking",
                title=f"Lesson with {inst_name}",
                description=f"Status: {b.status.replace('_', ' ').title()}",
                timestamp=b.updated_at if getattr(b, "updated_at", None) else b.scheduled_start,
                status=b.status,
            )
        )
    for ev in evaluations[:4]:
        activities.append(
            StudentActivityItem(
                id=f"ev-{ev.id}",
                category="progress",
                title=f"Skill evaluated: {ev.skill_area}",
                description=f"Rating: {ev.status.replace('_', ' ').title()}"
                + (f" ({ev.score}/100)" if ev.score is not None else ""),
                timestamp=ev.evaluated_at,
                status=ev.status,
            )
        )
    for ae in admission_events[:4]:
        activities.append(
            StudentActivityItem(
                id=f"adm-{ae.id}",
                category="admission",
                title=f"Admission status: {ae.to_status.replace('_', ' ').title()}",
                description=ae.note or f"Updated from {ae.from_status.replace('_', ' ')}",
                timestamp=ae.created_at,
                status=ae.to_status,
            )
        )
    activities.sort(key=lambda a: a.timestamp if a.timestamp.tzinfo else a.timestamp.replace(tzinfo=timezone.utc), reverse=True)

    # Canonical published courses NOT currently actively/pending enrolled by this student.
    open_enrolled_course_ids = {
        e.course_id
        for e, _ in enrollment_rows
        if e.status in (EnrollmentStatus.ACTIVE.value, EnrollmentStatus.PAUSED.value)
    }
    available_course_filters = [
        Course.school_id == ctx.school_id,
        Course.is_active.is_(True),
    ]
    if open_enrolled_course_ids:
        available_course_filters.append(Course.id.notin_(open_enrolled_course_ids))
    available_course_rows = db.execute(
        select(Course)
        .where(*available_course_filters)
        .order_by(Course.base_fee.asc(), Course.name.asc())
    ).scalars().all()
    available_courses = [
        StudentCourseSummary(
            id=c.id,
            name=c.name,
            code=c.code,
            description=c.description,
            vehicle_category=c.vehicle_category,
            duration_days=c.duration_days,
            total_lessons=c.total_lessons,
            lesson_duration_minutes=c.lesson_duration_minutes,
            base_fee=c.base_fee,
            includes_licence_assistance=c.includes_licence_assistance,
            syllabus=c.syllabus,
            is_active=c.is_active,
        )
        for c in available_course_rows
    ]

    return StudentPortalOverview(
        student=_to_student_read(db, student),
        school=school_summary,
        stats=stats,
        enrollments=enrollment_overviews,
        available_courses=available_courses,
        instructors=instructor_summaries,
        upcoming_bookings=upcoming_details,
        recent_bookings=recent_details,
        payment_summary=payment_summary,
        invoices=[InvoiceRead.model_validate(i) for i in invoices],
        payments=[PaymentRead.model_validate(p) for p in payments],
        progress=progress_summary,
        licences=[LicenceApplicationRead.model_validate(lic) for lic in licences],
        certificates=certificates,
        notifications=[NotificationRead.model_validate(n) for n in notifications],
        recent_activities=activities[:15],
    )


@router.get(
    "/me/overview",
    response_model=StudentPortalOverview,
    summary="Unified real-data overview for the authenticated Student Portal",
)
def get_my_student_overview(
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
) -> StudentPortalOverview:
    student = _require_current_student(ctx, db)
    return _assemble_student_portal_data(ctx, db, student)


@router.get(
    "/me/enrollments",
    response_model=list[StudentEnrollmentOverview],
    summary="List all course enrollments for the authenticated student with payment and instructor details",
)
def list_my_enrollments(
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
) -> list[StudentEnrollmentOverview]:
    student = _require_current_student(ctx, db)
    return _assemble_student_portal_data(ctx, db, student).enrollments


@router.get(
    "/me/certificates",
    response_model=list[StudentCertificateItem],
    summary="List completion certificates derived strictly from completed enrollments",
)
def list_my_certificates(
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
) -> list[StudentCertificateItem]:
    student = _require_current_student(ctx, db)
    return _assemble_student_portal_data(ctx, db, student).certificates


@router.get(
    "/me/receipts/{payment_id}",
    response_model=StudentPaymentReceiptResponse,
    summary="Get authoritative payment receipt details for the authenticated student",
)
def get_my_payment_receipt(
    payment_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
) -> StudentPaymentReceiptResponse:
    student = _require_current_student(ctx, db)
    payment = db.execute(
        select(Payment).where(
            Payment.id == payment_id,
            Payment.school_id == ctx.school_id,
            Payment.student_id == student.id,
        )
    ).scalar_one_or_none()
    if payment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment receipt not found.")
    invoice = None
    course_name = None
    if payment.invoice_id is not None:
        invoice = db.execute(
            select(Invoice).where(
                Invoice.id == payment.invoice_id,
                Invoice.school_id == ctx.school_id,
                Invoice.student_id == student.id,
            )
        ).scalar_one_or_none()
        if invoice is not None and invoice.enrollment_id is not None:
            row = db.execute(
                select(Course.name)
                .join(Enrollment, Enrollment.course_id == Course.id)
                .where(
                    Enrollment.id == invoice.enrollment_id,
                    Enrollment.school_id == ctx.school_id,
                )
            ).first()
            if row is not None:
                course_name = row[0]
    return StudentPaymentReceiptResponse(
        payment=PaymentRead.model_validate(payment),
        invoice=InvoiceRead.model_validate(invoice) if invoice is not None else None,
        student_name=student.full_name,
        admission_number=student.admission_number,
        student_email=student.email,
        student_phone=student.phone,
        course_name=course_name,
        school=_student_school_summary(ctx),
    )


@router.post(
    "/me/course-orders",
    response_model=StudentOrderResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Request enrollment / create a pending-payment course order using existing invoice & enrollment rules",
)
def create_my_course_order(
    payload: StudentOrderRequest,
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
) -> StudentOrderResponse:
    student = _require_current_student(ctx, db)
    course = db.execute(
        select(Course).where(
            Course.id == payload.course_id,
            Course.school_id == ctx.school_id,
            Course.is_active.is_(True),
        )
    ).scalar_one_or_none()
    if course is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Selected course is not available at your driving school.",
        )

    # Prevent duplicate active or payment-pending enrollments for the same course.
    existing = db.execute(
        select(Enrollment)
        .where(
            Enrollment.school_id == ctx.school_id,
            Enrollment.student_id == student.id,
            Enrollment.course_id == course.id,
            Enrollment.status.in_((EnrollmentStatus.ACTIVE.value, EnrollmentStatus.PAUSED.value)),
        )
        .order_by(Enrollment.enrolled_at.desc())
        .limit(1)
    ).scalar_one_or_none()
    if existing is not None:
        existing_invoice = db.execute(
            select(Invoice)
            .where(
                Invoice.school_id == ctx.school_id,
                Invoice.student_id == student.id,
                Invoice.enrollment_id == existing.id,
                Invoice.status != InvoiceStatus.CANCELLED.value,
            )
            .order_by(Invoice.created_at.desc())
            .limit(1)
        ).scalar_one_or_none()
        overview = _assemble_student_portal_data(ctx, db, student)
        matched = next((e for e in overview.enrollments if e.id == existing.id), None)
        if matched is not None:
            return StudentOrderResponse(
                enrollment=matched,
                invoice=InvoiceRead.model_validate(existing_invoice) if existing_invoice else None,
                duplicate_prevented=True,
                message=(
                    f"You already have an open enrollment for {course.name}. "
                    "No duplicate order or invoice was created."
                ),
            )

    # Preserve existing instructor assignment rules (same-school active instructor only).
    assigned_instructor_id: uuid.UUID | None = None
    if payload.preferred_instructor_id is not None:
        inst = db.execute(
            select(Instructor.id).where(
                Instructor.id == payload.preferred_instructor_id,
                Instructor.school_id == ctx.school_id,
                Instructor.is_active.is_(True),
            )
        ).first()
        if inst is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Requested instructor is not available in this school.",
            )
        assigned_instructor_id = inst[0]

    start = payload.start_date or date.today()
    target_date = start + timedelta(days=course.duration_days)
    bd = calculate_fee_breakdown(
        base_fee=course.base_fee,
        discount_amount=Decimal("0.00"),
        gst_rate=ctx.school.default_gst_rate,
    )

    # Never activate a paid enrollment from the frontend — keep PAUSED until backend payment verification.
    enrollment = Enrollment(
        school_id=ctx.school_id,
        student_id=student.id,
        course_id=course.id,
        assigned_instructor_id=assigned_instructor_id,
        start_date=start,
        target_completion_date=target_date,
        agreed_fee=course.base_fee,
        discount_amount=Decimal("0.00"),
        status=(
            EnrollmentStatus.ACTIVE.value
            if bd.total_payable <= Decimal("0.00")
            else EnrollmentStatus.PAUSED.value
        ),
    )
    db.add(enrollment)
    db.flush()

    invoice = Invoice(
        school_id=ctx.school_id,
        student_id=student.id,
        enrollment_id=enrollment.id,
        invoice_number=generate_doc_number("INV"),
        subtotal=bd.base_fee,
        discount_amount=bd.discount_amount,
        tax_amount=bd.total_tax,
        total_amount=bd.total_payable,
        amount_paid=Decimal("0.00"),
        balance_due=bd.total_payable,
        due_date=start + timedelta(days=7),
        gst_rate=bd.gst_rate,
        cgst_amount=bd.cgst_amount,
        sgst_amount=bd.sgst_amount,
        igst_amount=bd.igst_amount,
        govt_fee=bd.govt_fee,
        is_interstate=False,
        status=InvoiceStatus.ISSUED.value if bd.total_payable > 0 else InvoiceStatus.PAID.value,
        notes=(
            f"Student portal course order: {course.name} (GST {bd.gst_rate}%)"
            + (f" — {payload.notes.strip()}" if payload.notes and payload.notes.strip() else "")
        ),
    )
    db.add(invoice)
    db.flush()

    # Notify student, management (Owner & Staff), and assigned instructor without duplicates.
    _student_notify_once(
        db,
        school_id=ctx.school_id,
        recipient_user_id=student.user_id,
        student_id=student.id,
        category=NotificationCategory.PAYMENT_DUE,
        title=f"Course Order Created: {course.name}",
        message=(
            f"Invoice {invoice.invoice_number} for ₹{bd.total_payable:,.2f} has been generated. "
            "Your enrollment activates automatically once payment is verified by the school."
        ),
        metadata_json={"enrollment_id": str(enrollment.id), "invoice_id": str(invoice.id)},
    )
    mgmt_users = db.execute(
        select(SchoolMember.user_id).where(
            SchoolMember.school_id == ctx.school_id,
            SchoolMember.is_active.is_(True),
            SchoolMember.role.in_((UserRole.SCHOOL_OWNER.value, UserRole.STAFF.value)),
        )
    ).scalars().all()
    for uid in mgmt_users:
        _student_notify_once(
            db,
            school_id=ctx.school_id,
            recipient_user_id=uid,
            student_id=student.id,
            category=NotificationCategory.GENERAL,
            title=f"New Course Order: {student.full_name}",
            message=(
                f"{student.full_name} ({student.admission_number}) ordered {course.name}. "
                f"Invoice {invoice.invoice_number} (₹{bd.total_payable:,.2f}) awaits payment verification."
            ),
            metadata_json={"enrollment_id": str(enrollment.id), "invoice_id": str(invoice.id)},
        )
    if assigned_instructor_id is not None:
        inst_user = db.execute(
            select(Instructor.user_id).where(
                Instructor.id == assigned_instructor_id,
                Instructor.school_id == ctx.school_id,
            )
        ).scalar_one_or_none()
        if inst_user is not None:
            _student_notify_once(
                db,
                school_id=ctx.school_id,
                recipient_user_id=inst_user,
                student_id=student.id,
                category=NotificationCategory.GENERAL,
                title=f"Upcoming Student Course: {course.name}",
                message=(
                    f"{student.full_name} ({student.admission_number}) requested {course.name} "
                    "with you assigned (pending payment verification)."
                ),
                metadata_json={"enrollment_id": str(enrollment.id)},
            )

    db.commit()
    db.refresh(invoice)
    overview = _assemble_student_portal_data(ctx, db, student)
    created_enr = next(e for e in overview.enrollments if e.id == enrollment.id)
    return StudentOrderResponse(
        enrollment=created_enr,
        invoice=InvoiceRead.model_validate(invoice),
        duplicate_prevented=False,
        message=(
            f"Order created for {course.name}. Invoice {invoice.invoice_number} "
            f"(₹{bd.total_payable:,.2f}) is awaiting school payment verification."
        ),
    )


@router.post(
    "/{student_id}/link-registration",
    response_model=StudentRead,
    summary="Staff-approvedly link a verified registered user to an existing admission",
)
async def link_student_registration(
    student_id: uuid.UUID,
    payload: dict,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
    auth_service: Annotated[SupabaseAuthService, Depends(get_supabase_auth_service)],
) -> StudentRead:
    email = str(payload.get("email", "")).strip().lower()
    if "@" not in email or len(email) > 320:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="A valid email address is required.")

    student = db.execute(
        select(Student).where(Student.id == student_id, Student.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if student is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")
    if student.user_id is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This admission is already linked to an account.")
    if not student.email or student.email.strip().lower() != email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The account email must match the email on this admission.",
        )
    user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No registered account found for this email.")
    try:
        auth_profile = await auth_service.admin_get_user(auth_user_id=str(user.auth_user_id))
    except SupabaseAuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
    verified_email = str(auth_profile.get("email", "")).strip().lower()
    if verified_email != email or not (
        auth_profile.get("email_confirmed_at") or auth_profile.get("confirmed_at")
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="The student must verify ownership of this email address before the account can be linked.",
        )

    duplicate = db.execute(
        select(Student.id).where(
            Student.school_id == ctx.school_id,
            Student.user_id == user.id,
        )
    ).first()
    if duplicate is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This account is already linked to another admission.")

    existing_member = db.execute(
        select(SchoolMember).where(
            SchoolMember.school_id == ctx.school_id,
            SchoolMember.user_id == user.id,
            SchoolMember.role == UserRole.STUDENT.value,
        )
    ).scalar_one_or_none()
    if existing_member is None:
        db.add(
            SchoolMember(
                school_id=ctx.school_id,
                user_id=user.id,
                role=UserRole.STUDENT.value,
                is_active=(
                    student.status == StudentStatus.ACTIVE.value
                    and student.admission_status == "admitted"
                ),
                invited_by_id=ctx.user.id,
            )
        )
    else:
        existing_member.is_active = (
            student.status == StudentStatus.ACTIVE.value
            and student.admission_status == "admitted"
        )

    student.user_id = user.id
    user.registration_role = UserRole.STUDENT.value
    if not student.email:
        student.email = email
    db.commit()
    db.refresh(student)
    return _to_student_read(db, student)


@router.patch(
    "/me",
    response_model=StudentRead,
    summary="Update permitted fields on the current student's own profile",
)
def update_my_student_profile(
    payload: StudentUpdate,
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
) -> StudentRead:
    if ctx.role != UserRole.STUDENT:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Student role required.")
    student = db.execute(
        select(Student).where(Student.school_id == ctx.school_id, Student.user_id == ctx.user.id)
    ).scalar_one_or_none()
    if student is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student profile is not linked to this account.")
    allowed = {"full_name", "phone", "date_of_birth", "gender", "blood_group", "guardian_name", "emergency_contact_name", "emergency_contact_phone", "address", "city", "state", "pincode", "photo_path"}
    updates = payload.model_dump(exclude_unset=True)
    blocked = set(updates) - allowed
    if blocked:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="One or more profile fields are not editable by students.")
    for field, value in updates.items():
        setattr(student, field, value.value if hasattr(value, "value") else value)
    db.commit()
    db.refresh(student)
    return _to_student_read(db, student)


@router.get(
    "/{student_id}",
    response_model=StudentRead,
    summary="Get student details",
)
def get_student(
    student_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
) -> StudentRead:
    student = db.execute(
        select(Student).where(Student.id == student_id, Student.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if student is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")
    _check_student_access(ctx, db, student)
    return _to_student_read(db, student)


@router.patch(
    "/{student_id}",
    response_model=StudentRead,
    summary="Update student profile or admission status (syncs student login active status)",
)
def update_student(
    student_id: uuid.UUID,
    payload: StudentUpdate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> StudentRead:
    student = db.execute(
        select(Student).where(Student.id == student_id, Student.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if student is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")

    updates = payload.model_dump(exclude_unset=True)
    if "user_id" in updates:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Use the verified registration-link endpoint to associate an account.",
        )
    if "email" in updates and updates["email"]:
        updates["email"] = str(updates["email"]).lower()
    if (
        updates.get("status") == StudentStatus.ACTIVE
        or updates.get("status") == StudentStatus.ACTIVE.value
    ) and student.admission_status != "admitted":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Confirm the admission through the admission workflow before activating portal access.",
        )
    previous_status = student.status
    if "status" in updates:
        target_status = updates["status"].value if hasattr(updates["status"], "value") else updates["status"]
        if target_status not in _STUDENT_STATUS_TRANSITIONS[student.status]:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Invalid student status transition from {student.status} to {target_status}.",
            )
    for field, value in updates.items():
        setattr(student, field, value.value if hasattr(value, "value") else value)

    if "status" in updates:
        _sync_student_membership(db, student)
        if student.status != previous_status:
            db.add(
                StudentAdmissionEvent(
                    school_id=ctx.school_id,
                    student_id=student.id,
                    actor_user_id=ctx.user.id,
                    from_status=previous_status,
                    to_status=student.status,
                    note="Student status changed by Staff.",
                )
            )

    db.commit()
    db.refresh(student)
    return _to_student_read(db, student)


@router.patch(
    "/{student_id}/admission",
    response_model=StudentRead,
    summary="Advance a student admission through validated school approval states",
)
def update_student_admission(
    student_id: uuid.UUID,
    payload: StudentAdmissionUpdate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> StudentRead:
    student_query = select(Student).where(
        Student.id == student_id,
        Student.school_id == ctx.school_id,
    )
    if db.bind is not None and db.bind.dialect.name == "postgresql":
        student_query = student_query.with_for_update()
    student = db.execute(student_query).scalar_one_or_none()
    if student is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")

    transitions = {
        "admission_processing": {"documents_pending", "payment_pending", "admitted", "rejected", "cancelled"},
        "documents_pending": {"payment_pending", "admitted", "rejected", "cancelled"},
        "payment_pending": {"documents_pending", "admitted", "rejected", "cancelled"},
        "admitted": set(),
        "rejected": set(),
        "cancelled": set(),
    }
    target = payload.admission_status
    previous_admission_status = student.admission_status
    if target not in transitions[student.admission_status]:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Invalid admission transition from {student.admission_status} to {target}.",
        )
    if target == "admitted":
        if not payload.confirmation_note or not payload.confirmation_note.strip():
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Record the school's admission and payment checks before confirming admission.",
            )
        enrollments = db.execute(
            select(Enrollment).where(
                Enrollment.school_id == ctx.school_id,
                Enrollment.student_id == student.id,
                Enrollment.status.in_(
                    [EnrollmentStatus.ACTIVE.value, EnrollmentStatus.PAUSED.value]
                ),
            )
        ).scalars().all()
        if not enrollments:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Assign a course and enrollment before confirming admission.",
            )
        for enrollment in enrollments:
            enrollment.status = EnrollmentStatus.ACTIVE.value
        student.status = StudentStatus.ACTIVE.value
    elif target in {"rejected", "cancelled"}:
        student.status = StudentStatus.DROPPED.value
    else:
        student.status = (
            StudentStatus.ON_HOLD.value
            if target in {"documents_pending", "payment_pending"}
            else StudentStatus.INQUIRY.value
        )

    student.admission_status = target
    _sync_student_membership(db, student)
    if target == "admitted" and student.user_id is not None:
        member = db.execute(
            select(SchoolMember).where(
                SchoolMember.school_id == ctx.school_id,
                SchoolMember.user_id == student.user_id,
            )
        ).scalar_one_or_none()
        if member is not None and member.role != UserRole.STUDENT.value:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="The linked account has a conflicting role at this school.",
            )
        if member is None:
            db.add(
                SchoolMember(
                    school_id=ctx.school_id,
                    user_id=student.user_id,
                    role=UserRole.STUDENT.value,
                    is_active=True,
                    invited_by_id=ctx.user.id,
                )
            )
        else:
            member.is_active = True

    db.add(
        StudentAdmissionEvent(
            school_id=ctx.school_id,
            student_id=student.id,
            actor_user_id=ctx.user.id,
            from_status=previous_admission_status,
            to_status=target,
            note=payload.confirmation_note.strip() if payload.confirmation_note else None,
        )
    )
    db.commit()
    db.refresh(student)
    return _to_student_read(db, student)


@router.get(
    "/{student_id}/admission-history",
    summary="Read admission audit history for an authorized school record",
)
def list_student_admission_history(
    student_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
) -> list[dict[str, object]]:
    student = db.execute(
        select(Student).where(
            Student.id == student_id,
            Student.school_id == ctx.school_id,
        )
    ).scalar_one_or_none()
    if student is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")
    _check_student_access(ctx, db, student)
    events = db.execute(
        select(StudentAdmissionEvent)
        .where(
            StudentAdmissionEvent.school_id == ctx.school_id,
            StudentAdmissionEvent.student_id == student.id,
        )
        .order_by(StudentAdmissionEvent.created_at.desc())
    ).scalars().all()
    return [
        {
            "id": str(event.id),
            "from_status": event.from_status,
            "to_status": event.to_status,
            "note": event.note,
            "actor_user_id": str(event.actor_user_id) if event.actor_user_id else None,
            "created_at": event.created_at.isoformat(),
        }
        for event in events
    ]


@router.delete(
    "/{student_id}",
    response_model=MessageResponse,
    summary="Delete a student (if no invoices/payments exist)",
)
def delete_student(
    student_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> MessageResponse:
    student = db.execute(
        select(Student).where(Student.id == student_id, Student.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if student is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")
    has_financials = db.execute(
        select(func.count(Invoice.id)).where(
            Invoice.school_id == ctx.school_id,
            Invoice.student_id == student.id,
        )
    ).scalar_one() > 0 or db.execute(
        select(func.count(Payment.id)).where(
            Payment.school_id == ctx.school_id,
            Payment.student_id == student.id,
        )
    ).scalar_one() > 0
    if has_financials:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete student with linked invoices or payments. Deactivate them instead.",
        )
    try:
        db.delete(student)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete student with linked invoices or payments. Deactivate them instead.",
        ) from exc
    return MessageResponse(message="Student deleted.")


# ---------------------------------------------------------------------------
# Course Enrollments
# ---------------------------------------------------------------------------


@router.get(
    "/{student_id}/enrollments",
    response_model=list[EnrollmentRead],
    summary="List course enrollments for a student",
)
def list_student_enrollments(
    student_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
) -> list[EnrollmentRead]:
    student = db.execute(
        select(Student).where(Student.id == student_id, Student.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if student is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")
    _check_student_access(ctx, db, student)

    enrollments = db.execute(
        select(Enrollment)
        .where(Enrollment.student_id == student_id, Enrollment.school_id == ctx.school_id)
        .order_by(Enrollment.enrolled_at.desc())
    ).scalars().all()
    return [_to_enrollment_read(db, e) for e in enrollments]


@router.post(
    "/{student_id}/enrollments",
    response_model=EnrollmentRead,
    status_code=status.HTTP_201_CREATED,
    summary="Enroll a student in a course (optionally auto-creating a fee invoice)",
)
def enroll_student(
    student_id: uuid.UUID,
    payload: EnrollmentCreate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> EnrollmentRead:
    student = db.execute(
        select(Student).where(Student.id == student_id, Student.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if student is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")

    course = db.execute(
        select(Course).where(Course.id == payload.course_id, Course.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if course is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")

    if payload.assigned_instructor_id is not None:
        inst = db.execute(
            select(Instructor.id).where(
                Instructor.id == payload.assigned_instructor_id,
                Instructor.school_id == ctx.school_id,
            )
        ).first()
        if inst is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Assigned instructor not found in this school.",
            )

    agreed_fee = payload.agreed_fee if payload.agreed_fee is not None else course.base_fee
    start = payload.start_date or date.today()
    target_date = payload.target_completion_date or (start + timedelta(days=course.duration_days))

    enrollment = Enrollment(
        school_id=ctx.school_id,
        student_id=student.id,
        course_id=course.id,
        assigned_instructor_id=payload.assigned_instructor_id,
        start_date=start,
        target_completion_date=target_date,
        agreed_fee=agreed_fee,
        discount_amount=payload.discount_amount,
        status=(
            EnrollmentStatus.ACTIVE.value
            if student.status == StudentStatus.ACTIVE.value
            and student.admission_status == "admitted"
            else EnrollmentStatus.PAUSED.value
        ),
    )
    db.add(enrollment)
    db.flush()

    if payload.auto_create_invoice:
        bd = calculate_fee_breakdown(
            base_fee=agreed_fee,
            discount_amount=payload.discount_amount,
            gst_rate=ctx.school.default_gst_rate,
        )
        invoice = Invoice(
            school_id=ctx.school_id,
            student_id=student.id,
            enrollment_id=enrollment.id,
            invoice_number=generate_doc_number("INV"),
            subtotal=bd.base_fee,
            discount_amount=bd.discount_amount,
            tax_amount=bd.total_tax,
            total_amount=bd.total_payable,
            amount_paid=Decimal("0.00"),
            balance_due=bd.total_payable,
            due_date=start + timedelta(days=15),
            gst_rate=bd.gst_rate,
            cgst_amount=bd.cgst_amount,
            sgst_amount=bd.sgst_amount,
            igst_amount=bd.igst_amount,
            govt_fee=bd.govt_fee,
            is_interstate=False,
            status=InvoiceStatus.ISSUED.value if bd.total_payable > 0 else InvoiceStatus.PAID.value,
            notes=f"Auto-generated for course enrollment: {course.name} (GST {bd.gst_rate}%)",
        )
        db.add(invoice)

    db.commit()
    db.refresh(enrollment)
    return _to_enrollment_read(db, enrollment)


@router.patch(
    "/{student_id}/enrollments/{enrollment_id}",
    response_model=EnrollmentRead,
    summary="Update a student's course enrollment (validates tenant instructor assignment)",
)
def update_enrollment(
    student_id: uuid.UUID,
    enrollment_id: uuid.UUID,
    payload: EnrollmentUpdate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> EnrollmentRead:
    enrollment = db.execute(
        select(Enrollment).where(
            Enrollment.id == enrollment_id,
            Enrollment.student_id == student_id,
            Enrollment.school_id == ctx.school_id,
        )
    ).scalar_one_or_none()
    if enrollment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Enrollment not found.")

    updates = payload.model_dump(exclude_unset=True)
    if "assigned_instructor_id" in updates and updates["assigned_instructor_id"] is not None:
        inst = db.execute(
            select(Instructor.id).where(
                Instructor.id == updates["assigned_instructor_id"],
                Instructor.school_id == ctx.school_id,
            )
        ).first()
        if inst is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Assigned instructor not found in this school.",
            )

    for field, value in updates.items():
        setattr(enrollment, field, value.value if hasattr(value, "value") else value)
    db.commit()
    db.refresh(enrollment)
    return _to_enrollment_read(db, enrollment)


def _get_enrollment_for_signature(
    ctx: SchoolContext,
    db: Session,
    student_id: uuid.UUID,
    enrollment_id: uuid.UUID,
) -> Enrollment:
    if ctx.role == UserRole.INSTRUCTOR:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Instructors cannot access or sign enrollment agreements.",
        )

    student = db.execute(
        select(Student).where(Student.id == student_id, Student.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if student is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")

    if ctx.role == UserRole.STUDENT and student.user_id != ctx.user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Students may only access or sign their own enrollment.",
        )

    enrollment = db.execute(
        select(Enrollment).where(
            Enrollment.id == enrollment_id,
            Enrollment.student_id == student_id,
            Enrollment.school_id == ctx.school_id,
        )
    ).scalar_one_or_none()
    if enrollment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Enrollment not found.")
    return enrollment


@router.post(
    "/{student_id}/enrollments/{enrollment_id}/signature",
    response_model=EnrollmentRead,
    summary="Attach an authorized private phone e-signature to a course enrollment",
)
def attach_enrollment_signature(
    student_id: uuid.UUID,
    enrollment_id: uuid.UUID,
    payload: EnrollmentSignatureRequest,
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
) -> EnrollmentRead:
    enrollment = _get_enrollment_for_signature(ctx, db, student_id, enrollment_id)

    clean_path = payload.signature_document_path.strip()
    expected_prefix = f"{ctx.school_id}/signatures/"
    if (
        not clean_path.startswith(expected_prefix)
        or ".." in clean_path
        or "\\" in clean_path
        or clean_path == expected_prefix
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid signature path; must reside inside this school's private signatures folder.",
        )
    try:
        assert_path_belongs_to_school(ctx.school_id, clean_path)
    except StorageServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    signer_name = payload.signed_by_name.strip()
    if len(signer_name) < 2:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="signed_by_name must contain at least 2 non-whitespace characters.",
        )

    enrollment.signature_document_path = clean_path
    enrollment.signed_by_name = signer_name
    enrollment.signed_by_user_id = ctx.user.id
    enrollment.signed_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(enrollment)
    return _to_enrollment_read(db, enrollment)


@router.post(
    "/{student_id}/enrollments/{enrollment_id}/signature/upload",
    response_model=EnrollmentSignatureUploadResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload and attach a private e-signature directly to Supabase Storage (owner student or staff)",
)
async def upload_enrollment_signature(
    student_id: uuid.UUID,
    enrollment_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
    storage: Annotated[SupabaseStorageService, Depends(get_storage_service)],
    signed_by_name: str = Form(..., min_length=2, max_length=200),
    file: UploadFile = File(...),
) -> EnrollmentSignatureUploadResponse:
    enrollment = _get_enrollment_for_signature(ctx, db, student_id, enrollment_id)
    signer_name = signed_by_name.strip()
    if len(signer_name) < 2:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="signed_by_name must contain at least 2 non-whitespace characters.",
        )

    data = await file.read()
    content_type = file.content_type or "application/octet-stream"
    try:
        object_path = await storage.upload_bytes(
            school_id=ctx.school_id,
            category="signatures",
            filename=file.filename or "signature.png",
            content_type=content_type,
            data=data,
        )
    except StorageServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    enrollment.signature_document_path = object_path
    enrollment.signed_by_name = signer_name
    enrollment.signed_by_user_id = ctx.user.id
    enrollment.signed_at = datetime.now(timezone.utc)
    try:
        db.commit()
        db.refresh(enrollment)
    except Exception:
        db.rollback()
        try:
            await storage.delete_object(school_id=ctx.school_id, object_path=object_path)
        except StorageServiceError:
            pass
        raise

    signed_url: str | None = None
    try:
        signed_url = await storage.create_signed_url(
            school_id=ctx.school_id,
            object_path=object_path,
            expires_in=300,
        )
    except StorageServiceError:
        signed_url = None

    return EnrollmentSignatureUploadResponse(
        enrollment=_to_enrollment_read(db, enrollment),
        signed_url=signed_url,
        expires_in=300,
    )


@router.get(
    "/{student_id}/enrollments/{enrollment_id}/signature-url",
    response_model=SignedUrlResponse,
    summary="Generate an authorized short-lived signed URL for an enrollment signature",
)
async def get_enrollment_signature_url(
    student_id: uuid.UUID,
    enrollment_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
    storage: Annotated[SupabaseStorageService, Depends(get_storage_service)],
    expires_in: int = Query(default=300, ge=60, le=3600),
) -> SignedUrlResponse:
    enrollment = _get_enrollment_for_signature(ctx, db, student_id, enrollment_id)
    if not enrollment.signature_document_path:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No signature document is attached to this enrollment.",
        )
    try:
        signed_url = await storage.create_signed_url(
            school_id=ctx.school_id,
            object_path=enrollment.signature_document_path,
            expires_in=expires_in,
        )
    except StorageServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
    return SignedUrlResponse(
        path=enrollment.signature_document_path,
        signed_url=signed_url,
        expires_in=expires_in,
    )


@router.post(
    "/{student_id}/invite",
    status_code=status.HTTP_201_CREATED,
    summary="Generate a single-use, expiring (72h) account activation invitation for an existing student",
)
def invite_student(
    student_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    """Create a hashed single-use invitation without creating a duplicate student record."""
    import hashlib
    import secrets
    from datetime import datetime, timedelta, timezone

    from app.models.invitation import StudentInvitation

    student = db.execute(
        select(Student).where(Student.id == student_id, Student.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if student is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")
    if student.user_id is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This student already has an active login account.",
        )
    if not student.email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Add an email address to the student profile before generating an invitation.",
        )

    prior_unused = db.execute(
        select(StudentInvitation).where(
            StudentInvitation.student_id == student.id,
            StudentInvitation.school_id == ctx.school_id,
            StudentInvitation.used_at.is_(None),
        )
    ).scalars().all()
    for prior in prior_unused:
        prior.used_at = datetime.now(timezone.utc)

    raw_token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
    expires_at = datetime.now(timezone.utc) + timedelta(hours=72)

    invitation = StudentInvitation(
        school_id=ctx.school_id,
        student_id=student.id,
        email=student.email.strip().lower(),
        phone=student.phone,
        token_hash=token_hash,
        expires_at=expires_at,
        created_by_id=ctx.user.id,
    )
    db.add(invitation)
    db.commit()
    db.refresh(invitation)

    return {
        "invitation_id": str(invitation.id),
        "student_id": str(student.id),
        "email": invitation.email,
        "expires_at": invitation.expires_at.isoformat(),
        "activation_path": f"/student/activate?token={raw_token}",
        "message": "Invitation link created (valid for 72 hours, single-use). Configure SMTP to deliver automatically.",
    }
