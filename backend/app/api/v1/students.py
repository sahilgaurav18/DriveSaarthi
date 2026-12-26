"""Student registration, admission, and course enrollment endpoints."""

from __future__ import annotations

import uuid
from datetime import date, timedelta
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import (
    PaginationParams,
    SchoolContext,
    build_paginated,
    get_current_membership,
    get_pagination,
    require_instructor,
    require_school_staff,
)
from app.core.database import get_db, handle_integrity_error
from app.models.base import InvoiceStatus, StudentStatus, UserRole
from app.models.course import Course
from app.models.instructor import Instructor
from app.models.payment import Invoice
from app.models.student import Enrollment, Student
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.student import (
    EnrollmentCreate,
    EnrollmentRead,
    EnrollmentUpdate,
    StudentCreate,
    StudentRead,
    StudentUpdate,
)
from app.services.payments import compute_invoice_totals, generate_doc_number

router = APIRouter(prefix="/students", tags=["Students"])


def _check_student_access(ctx: SchoolContext, student: Student) -> None:
    if ctx.role == UserRole.STUDENT and student.user_id != ctx.user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Students may only access their own record.",
        )


@router.get(
    "",
    response_model=PaginatedResponse[StudentRead],
    summary="List students in the current driving school",
)
def list_students(
    ctx: Annotated[SchoolContext, Depends(require_instructor)],
    db: Annotated[Session, Depends(get_db)],
    pagination: Annotated[PaginationParams, Depends(get_pagination)],
    student_status: StudentStatus | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None, max_length=100),
) -> dict:
    filters = [Student.school_id == ctx.school_id]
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
    return build_paginated([StudentRead.model_validate(s) for s in rows], total, pagination)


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
    return StudentRead.model_validate(student)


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
    _check_student_access(ctx, student)
    return StudentRead.model_validate(student)


@router.patch(
    "/{student_id}",
    response_model=StudentRead,
    summary="Update student profile or admission status",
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
    db.commit()
    db.refresh(student)
    return StudentRead.model_validate(student)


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
    try:
        db.delete(student)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete student with linked invoices or payments.",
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
    _check_student_access(ctx, student)

    enrollments = db.execute(
        select(Enrollment)
        .where(Enrollment.student_id == student_id, Enrollment.school_id == ctx.school_id)
        .order_by(Enrollment.enrolled_at.desc())
    ).scalars().all()
    return [EnrollmentRead.model_validate(e) for e in enrollments]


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
        total = compute_invoice_totals(agreed_fee, payload.discount_amount, Decimal("0.00"))
        invoice = Invoice(
            school_id=ctx.school_id,
            student_id=student.id,
            enrollment_id=enrollment.id,
            invoice_number=generate_doc_number("INV"),
            subtotal=agreed_fee,
            discount_amount=payload.discount_amount,
            tax_amount=Decimal("0.00"),
            total_amount=total,
            amount_paid=Decimal("0.00"),
            balance_due=total,
            due_date=start + timedelta(days=15),
            status=InvoiceStatus.ISSUED.value if total > 0 else InvoiceStatus.PAID.value,
            notes=f"Auto-generated for course enrollment: {course.name}",
        )
        db.add(invoice)

    db.commit()
    db.refresh(enrollment)
    return EnrollmentRead.model_validate(enrollment)


@router.patch(
    "/{student_id}/enrollments/{enrollment_id}",
    response_model=EnrollmentRead,
    summary="Update a student's course enrollment",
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
    for field, value in updates.items():
        setattr(enrollment, field, value.value if hasattr(value, "value") else value)
    db.commit()
    db.refresh(enrollment)
    return EnrollmentRead.model_validate(enrollment)
