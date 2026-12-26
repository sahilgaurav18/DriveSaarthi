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
    get_current_instructor_record,
    get_current_membership,
    get_pagination,
    require_instructor,
    require_school_staff,
)
from app.core.database import get_db, handle_integrity_error
from app.models.base import InvoiceStatus, StudentStatus, UserRole
from app.models.booking import Booking
from app.models.course import Course
from app.models.instructor import Instructor
from app.models.payment import Invoice, Payment
from app.models.school import SchoolMember
from app.models.student import Enrollment, Student
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.file import SignedUrlResponse
from app.schemas.student import (
    EnrollmentCreate,
    EnrollmentRead,
    EnrollmentSignatureRequest,
    EnrollmentSignatureUploadResponse,
    EnrollmentUpdate,
    StudentCreate,
    StudentRead,
    StudentUpdate,
)
from app.services.bookings import compute_remaining_lessons
from app.services.financials import calculate_fee_breakdown
from app.services.payments import generate_doc_number
from app.services.storage import (
    StorageServiceError,
    SupabaseStorageService,
    assert_path_belongs_to_school,
    get_storage_service,
)

router = APIRouter(prefix="/students", tags=["Students"])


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


def _to_student_read(db: Session, student: Student) -> StudentRead:
    """Attach the student's latest enrollment/course/instructor summary (no schema change)."""
    base = StudentRead.model_validate(student)
    row = db.execute(
        select(Enrollment, Course)
        .join(Course, Course.id == Enrollment.course_id)
        .where(
            Enrollment.student_id == student.id,
            Enrollment.school_id == student.school_id,
        )
        .order_by(Enrollment.enrolled_at.desc())
        .limit(1)
    ).first()
    if row is None:
        return base
    enrollment, course = row
    return base.model_copy(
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
        member.is_active = student.status != StudentStatus.DROPPED.value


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
    return build_paginated([_to_student_read(db, s) for s in rows], total, pagination)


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
    admission_no = (payload.admission_number or generate_doc_number("ADM")).upper()
    student = Student(
        school_id=ctx.school_id,
        user_id=payload.user_id,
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
        status=payload.status.value,
        notes=payload.notes,
    )
    db.add(student)
    try:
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
    if "email" in updates and updates["email"]:
        updates["email"] = str(updates["email"]).lower()
    for field, value in updates.items():
        setattr(student, field, value.value if hasattr(value, "value") else value)

    if "status" in updates:
        _sync_student_membership(db, student)

    db.commit()
    db.refresh(student)
    return _to_student_read(db, student)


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
        "activation_path": f"/auth/student-signup?token={raw_token}",
        "message": "Invitation link created (valid for 72 hours, single-use). Configure SMTP to deliver automatically.",
    }
