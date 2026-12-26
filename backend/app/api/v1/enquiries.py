"""Enquiry management, follow-up notes, and duplicate-safe conversion to Student."""

from __future__ import annotations

import uuid
from datetime import date
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import (
    PaginationParams,
    SchoolContext,
    build_paginated,
    get_pagination,
    require_school_staff,
)
from app.core.database import get_db
from app.models.base import EnrollmentStatus, StudentStatus
from app.models.course import Course
from app.models.enquiry import Enquiry, EnquiryNote
from app.models.instructor import Instructor
from app.models.student import Enrollment, Student
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.enquiry import (
    EnquiryConvertRequest,
    EnquiryConvertResponse,
    EnquiryCreate,
    EnquiryNoteCreate,
    EnquiryNoteRead,
    EnquiryRead,
    EnquiryStatus,
    EnquiryUpdate,
)

router = APIRouter(prefix="/enquiries", tags=["Enquiries"])


@router.get(
    "",
    response_model=PaginatedResponse[EnquiryRead],
    summary="List enquiries with search, filters, archive flag, and pagination",
)
def list_enquiries(
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
    pagination: Annotated[PaginationParams, Depends(get_pagination)],
    search: str | None = Query(default=None),
    enquiry_status: EnquiryStatus | None = Query(default=None, alias="status"),
    assigned_staff_id: uuid.UUID | None = Query(default=None),
    follow_up_before: date | None = Query(default=None),
    include_archived: bool = Query(default=False),
) -> dict:
    filters = [Enquiry.school_id == ctx.school_id]
    if not include_archived:
        filters.append(Enquiry.is_archived.is_(False))
    if enquiry_status is not None:
        filters.append(Enquiry.status == enquiry_status)
    if assigned_staff_id is not None:
        filters.append(Enquiry.assigned_staff_id == assigned_staff_id)
    if follow_up_before is not None:
        filters.append(Enquiry.follow_up_date <= follow_up_before)
    if search and search.strip():
        like = f"%{search.strip()}%"
        filters.append(
            or_(
                Enquiry.full_name.ilike(like),
                Enquiry.phone.ilike(like),
                Enquiry.email.ilike(like),
                Enquiry.source.ilike(like),
            )
        )

    total = db.execute(select(func.count(Enquiry.id)).where(*filters)).scalar_one()
    rows = (
        db.execute(
            select(Enquiry)
            .options(selectinload(Enquiry.follow_up_notes))
            .where(*filters)
            .order_by(Enquiry.created_at.desc())
            .offset(pagination.offset)
            .limit(pagination.page_size)
        )
        .scalars()
        .all()
    )
    return build_paginated([EnquiryRead.model_validate(e) for e in rows], total, pagination)


@router.post(
    "",
    response_model=EnquiryRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new student enquiry",
)
def create_enquiry(
    payload: EnquiryCreate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> EnquiryRead:
    if payload.interested_course_id is not None:
        if not db.execute(
            select(Course.id).where(
                Course.id == payload.interested_course_id,
                Course.school_id == ctx.school_id,
            )
        ).first():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")

    enquiry = Enquiry(
        school_id=ctx.school_id,
        full_name=payload.full_name.strip(),
        phone=payload.phone.strip(),
        email=str(payload.email).lower() if payload.email else None,
        source=payload.source.strip() or "Walk-in",
        interested_course_id=payload.interested_course_id,
        preferred_time=payload.preferred_time,
        status=payload.status,
        follow_up_date=payload.follow_up_date,
        assigned_staff_id=payload.assigned_staff_id,
        notes=payload.notes,
        is_archived=False,
    )
    db.add(enquiry)
    db.flush()

    if payload.notes and payload.notes.strip():
        db.add(
            EnquiryNote(
                school_id=ctx.school_id,
                enquiry_id=enquiry.id,
                author_user_id=ctx.user.id,
                note=payload.notes.strip(),
                follow_up_date=payload.follow_up_date,
            )
        )

    db.commit()
    loaded = db.execute(
        select(Enquiry)
        .options(selectinload(Enquiry.follow_up_notes))
        .where(Enquiry.id == enquiry.id)
    ).scalar_one()
    return EnquiryRead.model_validate(loaded)


@router.get(
    "/{enquiry_id}",
    response_model=EnquiryRead,
    summary="Get enquiry details and follow-up history",
)
def get_enquiry(
    enquiry_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> EnquiryRead:
    enquiry = db.execute(
        select(Enquiry)
        .options(selectinload(Enquiry.follow_up_notes))
        .where(Enquiry.id == enquiry_id, Enquiry.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if enquiry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Enquiry not found.")
    return EnquiryRead.model_validate(enquiry)


@router.patch(
    "/{enquiry_id}",
    response_model=EnquiryRead,
    summary="Update enquiry details, status, or follow-up date",
)
def update_enquiry(
    enquiry_id: uuid.UUID,
    payload: EnquiryUpdate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> EnquiryRead:
    enquiry = db.execute(
        select(Enquiry)
        .options(selectinload(Enquiry.follow_up_notes))
        .where(Enquiry.id == enquiry_id, Enquiry.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if enquiry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Enquiry not found.")

    updates = payload.model_dump(exclude_unset=True)
    if "email" in updates and updates["email"] is not None:
        updates["email"] = str(updates["email"]).lower()
    if "status" in updates and enquiry.converted_student_id is not None and updates["status"] != "converted":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Converted enquiry status cannot be reverted.",
        )

    for field, value in updates.items():
        setattr(enquiry, field, value)

    db.commit()
    db.refresh(enquiry)
    return EnquiryRead.model_validate(enquiry)


@router.post(
    "/{enquiry_id}/notes",
    response_model=EnquiryNoteRead,
    status_code=status.HTTP_201_CREATED,
    summary="Append a follow-up note to an enquiry's history",
)
def add_enquiry_note(
    enquiry_id: uuid.UUID,
    payload: EnquiryNoteCreate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> EnquiryNoteRead:
    enquiry = db.execute(
        select(Enquiry).where(Enquiry.id == enquiry_id, Enquiry.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if enquiry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Enquiry not found.")

    note = EnquiryNote(
        school_id=ctx.school_id,
        enquiry_id=enquiry.id,
        author_user_id=ctx.user.id,
        note=payload.note.strip(),
        follow_up_date=payload.follow_up_date,
    )
    db.add(note)
    if payload.follow_up_date is not None:
        enquiry.follow_up_date = payload.follow_up_date
        if enquiry.status == "new":
            enquiry.status = "follow_up"
    db.commit()
    db.refresh(note)
    return EnquiryNoteRead.model_validate(note)


@router.post(
    "/{enquiry_id}/convert",
    response_model=EnquiryConvertResponse,
    summary="Convert an enquiry into a Student record (duplicate-safe, preserves history)",
)
def convert_enquiry_to_student(
    enquiry_id: uuid.UUID,
    payload: EnquiryConvertRequest,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> EnquiryConvertResponse:
    enquiry = db.execute(
        select(Enquiry)
        .options(selectinload(Enquiry.follow_up_notes))
        .where(Enquiry.id == enquiry_id, Enquiry.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if enquiry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Enquiry not found.")
    if enquiry.converted_student_id is not None or enquiry.status == "converted":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This enquiry has already been converted into a student.",
        )

    existing_student = db.execute(
        select(Student).where(
            Student.school_id == ctx.school_id,
            Student.phone == enquiry.phone,
        )
    ).scalar_one_or_none()

    if existing_student is not None:
        student = existing_student
    else:
        admission_no = f"STU-{uuid.uuid4().hex[:8].upper()}"
        student = Student(
            school_id=ctx.school_id,
            admission_number=admission_no,
            full_name=enquiry.full_name,
            phone=enquiry.phone,
            email=enquiry.email,
            status=StudentStatus.ACTIVE.value,
            notes=f"Converted from enquiry ({enquiry.source}). {enquiry.notes or ''}".strip(),
        )
        db.add(student)
        db.flush()

    enrollment_id: uuid.UUID | None = None
    target_course_id = payload.course_id or enquiry.interested_course_id
    if target_course_id is not None:
        course = db.execute(
            select(Course).where(Course.id == target_course_id, Course.school_id == ctx.school_id)
        ).scalar_one_or_none()
        if course is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")
        if payload.assigned_instructor_id is not None:
            if not db.execute(
                select(Instructor.id).where(
                    Instructor.id == payload.assigned_instructor_id,
                    Instructor.school_id == ctx.school_id,
                )
            ).first():
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND, detail="Instructor not found."
                )

        agreed = payload.agreed_fee if payload.agreed_fee is not None else Decimal(str(course.base_fee))
        enrollment = Enrollment(
            school_id=ctx.school_id,
            student_id=student.id,
            course_id=course.id,
            assigned_instructor_id=payload.assigned_instructor_id,
            agreed_fee=agreed,
            completed_lessons=0,
            status=EnrollmentStatus.ACTIVE.value,
        )
        db.add(enrollment)
        db.flush()
        enrollment_id = enrollment.id

    enquiry.status = "converted"
    enquiry.converted_student_id = student.id
    db.add(
        EnquiryNote(
            school_id=ctx.school_id,
            enquiry_id=enquiry.id,
            author_user_id=ctx.user.id,
            note=f"Converted to student record ({student.admission_number}).",
        )
    )
    db.commit()

    loaded = db.execute(
        select(Enquiry)
        .options(selectinload(Enquiry.follow_up_notes))
        .where(Enquiry.id == enquiry.id)
    ).scalar_one()

    return EnquiryConvertResponse(
        enquiry=EnquiryRead.model_validate(loaded),
        student_id=student.id,
        enrollment_id=enrollment_id,
        message=(
            "Enquiry linked to existing student record."
            if existing_student is not None
            else "Enquiry converted to a new student record."
        ),
    )


@router.delete(
    "/{enquiry_id}",
    response_model=MessageResponse,
    summary="Archive an enquiry (preserves follow-up history)",
)
def archive_enquiry(
    enquiry_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> MessageResponse:
    enquiry = db.execute(
        select(Enquiry).where(Enquiry.id == enquiry_id, Enquiry.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if enquiry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Enquiry not found.")
    enquiry.is_archived = True
    db.commit()
    return MessageResponse(message="Enquiry archived.")
