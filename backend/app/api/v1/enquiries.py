"""Enquiry management, follow-up notes, and duplicate-safe conversion to Student."""

from __future__ import annotations

import uuid
from datetime import date
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.api.deps import (
    PaginationParams,
    SchoolContext,
    build_paginated,
    get_current_user,
    get_pagination,
    require_school_owner,
    require_school_staff,
)
from app.core.database import get_db
from app.models.base import EnrollmentStatus, StudentStatus, UserRole
from app.models.course import Course
from app.models.enquiry import Enquiry, EnquiryNote
from app.models.instructor import Instructor
from app.models.school import School, SchoolMember
from app.models.student import Enrollment, Student, StudentAdmissionEvent
from app.models.user import User
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.enquiry import (
    EnquiryConvertRequest,
    EnquiryConvertResponse,
    EnquiryCreate,
    EnquiryApprovalDecision,
    EnquiryNoteCreate,
    EnquiryNoteRead,
    EnquiryRead,
    EnquiryStatus,
    EnquiryUpdate,
    StudentSupportRequest,
)
from app.services.enquiry_routing import answer_from_school_data, sensitive_request_reason

router = APIRouter(prefix="/enquiries", tags=["Enquiries"])

_STATUS_TRANSITIONS: dict[str, set[str]] = {
    "new": {"new", "assigned", "in_progress", "responded", "closed", "follow_up", "admission_interested", "lost"},
    "assigned": {"assigned", "in_progress", "responded", "closed", "admission_interested", "lost"},
    "in_progress": {"in_progress", "responded", "closed", "admission_interested", "lost"},
    "responded": {"in_progress", "responded", "closed", "admission_interested", "lost"},
    "closed": {"closed", "in_progress", "responded", "admission_interested", "lost"},
    "contacted": {"assigned", "in_progress", "responded", "closed", "follow_up", "admission_interested", "lost"},
    "follow_up": {"assigned", "in_progress", "responded", "closed", "admission_interested", "lost"},
    "admission_interested": {"admission_interested", "lost"},
    "converted": {"converted"},
    "lost": {"lost"},
}


def _student_enquiry_read(enquiry: Enquiry) -> EnquiryRead:
    result = EnquiryRead.model_validate(enquiry)
    result.notes = None
    result.owner_approval_reason = None
    result.follow_up_notes = [note for note in result.follow_up_notes if not note.is_internal]
    return result


def _validate_staff_assignment(
    db: Session,
    *,
    school_id: uuid.UUID,
    staff_id: uuid.UUID | None,
) -> None:
    if staff_id is None:
        return
    assigned = db.execute(
        select(SchoolMember.id).where(
            SchoolMember.school_id == school_id,
            SchoolMember.user_id == staff_id,
            SchoolMember.role == UserRole.STAFF.value,
            SchoolMember.is_active.is_(True),
        )
    ).first()
    if assigned is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Assigned user is not active Staff at this school.",
        )


def _create_student_enquiry(
    payload: StudentSupportRequest,
    *,
    current_user: User,
    db: Session,
) -> EnquiryRead:
    school = db.execute(
        select(School).where(School.id == payload.school_id, School.is_active.is_(True))
    ).scalar_one_or_none()
    if school is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Driving school not found.")

    student_member = db.execute(
        select(SchoolMember.id).where(
            SchoolMember.school_id == school.id,
            SchoolMember.user_id == current_user.id,
            SchoolMember.role == UserRole.STUDENT.value,
        )
    ).first()
    if current_user.registration_role != UserRole.STUDENT.value and student_member is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Student account required.")

    student = db.execute(
        select(Student).where(
            Student.school_id == school.id,
            Student.user_id == current_user.id,
        )
    ).scalar_one_or_none()
    phone = student.phone if student is not None else current_user.phone
    if not phone:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Add a mobile number to your profile before contacting a school.",
        )
    if payload.interested_course_id is not None and db.execute(
        select(Course.id).where(
            Course.id == payload.interested_course_id,
            Course.school_id == school.id,
            Course.is_active.is_(True),
        )
    ).first() is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")

    reason = sensitive_request_reason(payload.subject, payload.message)
    enquiry = Enquiry(
        school_id=school.id,
        user_id=current_user.id,
        subject=payload.subject.strip(),
        full_name=student.full_name if student is not None else current_user.full_name,
        phone=phone,
        email=current_user.email,
        source="student_portal",
        interested_course_id=payload.interested_course_id,
        status="new",
        owner_approval_status="pending" if reason else None,
        owner_approval_reason=reason,
        is_archived=False,
    )
    db.add(enquiry)
    db.flush()
    db.add(
        EnquiryNote(
            school_id=school.id,
            enquiry_id=enquiry.id,
            author_user_id=current_user.id,
            note=f"{payload.subject.strip()}: {payload.message.strip()}",
            is_internal=False,
        )
    )
    if reason:
        db.add(
            EnquiryNote(
                school_id=school.id,
                enquiry_id=enquiry.id,
                note=reason,
                is_internal=True,
            )
        )
    else:
        answer = answer_from_school_data(
            db,
            school_id=school.id,
            course_id=payload.interested_course_id,
            question=f"{payload.subject}\n{payload.message}",
        )
        if answer:
            enquiry.status = "responded"
            db.add(
                EnquiryNote(
                    school_id=school.id,
                    enquiry_id=enquiry.id,
                    note=answer,
                    is_internal=False,
                )
            )
    db.commit()
    loaded = db.execute(
        select(Enquiry).options(selectinload(Enquiry.follow_up_notes)).where(Enquiry.id == enquiry.id)
    ).scalar_one()
    return _student_enquiry_read(loaded)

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
    "/support",
    response_model=EnquiryRead,
    status_code=status.HTTP_201_CREATED,
    summary="Submit a school-scoped enquiry as the authenticated student",
)
@router.post(
    "/mine",
    response_model=EnquiryRead,
    status_code=status.HTTP_201_CREATED,
    include_in_schema=False,
)
def create_student_support_enquiry(
    payload: StudentSupportRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> EnquiryRead:
    return _create_student_enquiry(payload, current_user=current_user, db=db)


@router.get(
    "/support",
    response_model=list[EnquiryRead],
    summary="List the authenticated student's own support enquiries",
)
@router.get(
    "/mine",
    response_model=list[EnquiryRead],
    include_in_schema=False,
)
def list_student_support_enquiries(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> list[EnquiryRead]:
    if (
        current_user.registration_role != UserRole.STUDENT.value
        and db.execute(
            select(SchoolMember.id).where(
                SchoolMember.user_id == current_user.id,
                SchoolMember.role == UserRole.STUDENT.value,
            )
        ).first()
        is None
    ):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Student role required.")
    rows = db.execute(
        select(Enquiry)
        .options(selectinload(Enquiry.follow_up_notes))
        .where(Enquiry.user_id == current_user.id)
        .order_by(Enquiry.created_at.desc())
    ).scalars().all()
    return [_student_enquiry_read(row) for row in rows]


@router.get(
    "/approvals",
    response_model=list[EnquiryRead],
    summary="List sensitive enquiry decisions awaiting Owner approval",
)
def list_owner_approval_requests(
    ctx: Annotated[SchoolContext, Depends(require_school_owner)],
    db: Annotated[Session, Depends(get_db)],
) -> list[EnquiryRead]:
    rows = db.execute(
        select(Enquiry)
        .options(selectinload(Enquiry.follow_up_notes))
        .where(
            Enquiry.school_id == ctx.school_id,
            Enquiry.owner_approval_status == "pending",
        )
        .order_by(Enquiry.created_at.asc())
    ).scalars().all()
    return [EnquiryRead.model_validate(row) for row in rows]


@router.post(
    "/{enquiry_id}/approval",
    response_model=EnquiryRead,
    summary="Approve or reject a sensitive enquiry decision as School Owner",
)
def decide_owner_approval(
    enquiry_id: uuid.UUID,
    payload: EnquiryApprovalDecision,
    ctx: Annotated[SchoolContext, Depends(require_school_owner)],
    db: Annotated[Session, Depends(get_db)],
) -> EnquiryRead:
    enquiry = db.execute(
        select(Enquiry)
        .options(selectinload(Enquiry.follow_up_notes))
        .where(
            Enquiry.id == enquiry_id,
            Enquiry.school_id == ctx.school_id,
        )
    ).scalar_one_or_none()
    if enquiry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Enquiry not found.")
    if enquiry.owner_approval_status != "pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This enquiry has no pending Owner approval.",
        )
    enquiry.owner_approval_status = payload.status
    db.add(
        EnquiryNote(
            school_id=ctx.school_id,
            enquiry_id=enquiry.id,
            author_user_id=ctx.user.id,
            note=f"Owner {payload.status}: {payload.decision_note.strip()}",
            is_internal=True,
        )
    )
    db.commit()
    db.refresh(enquiry)
    return EnquiryRead.model_validate(enquiry)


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
    if payload.status != "new":
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="New enquiries must start in the New status.",
        )
    if payload.interested_course_id is not None:
        if not db.execute(
            select(Course.id).where(
                Course.id == payload.interested_course_id,
                Course.school_id == ctx.school_id,
            )
        ).first():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")
    _validate_staff_assignment(
        db,
        school_id=ctx.school_id,
        staff_id=payload.assigned_staff_id,
    )

    enquiry = Enquiry(
        school_id=ctx.school_id,
        subject=None,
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
                is_internal=True,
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
        .with_for_update()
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
    if "status" in updates and updates["status"] not in _STATUS_TRANSITIONS[enquiry.status]:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Invalid enquiry status transition from {enquiry.status} to {updates['status']}.",
        )
    if "status" in updates and enquiry.converted_student_id is not None and updates["status"] != "admission_interested":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An enquiry linked to an admission cannot leave Admission Interested.",
        )
    if "assigned_staff_id" in updates:
        _validate_staff_assignment(
            db,
            school_id=ctx.school_id,
            staff_id=updates["assigned_staff_id"],
        )
        if (
            updates["assigned_staff_id"] is not None
            and "status" not in updates
            and enquiry.status == "new"
        ):
            updates["status"] = "assigned"

    previous_status = enquiry.status
    previous_assignment = enquiry.assigned_staff_id
    for field, value in updates.items():
        setattr(enquiry, field, value)
    if "status" in updates and updates["status"] != previous_status:
        db.add(
            EnquiryNote(
                school_id=ctx.school_id,
                enquiry_id=enquiry.id,
                author_user_id=ctx.user.id,
                note=f"Status changed from {previous_status} to {updates['status']}.",
                is_internal=True,
            )
        )
    if "assigned_staff_id" in updates and updates["assigned_staff_id"] != previous_assignment:
        db.add(
            EnquiryNote(
                school_id=ctx.school_id,
                enquiry_id=enquiry.id,
                author_user_id=ctx.user.id,
                note="Enquiry assignment updated.",
                is_internal=True,
            )
        )
    if updates and "status" not in updates and "assigned_staff_id" not in updates:
        db.add(
            EnquiryNote(
                school_id=ctx.school_id,
                enquiry_id=enquiry.id,
                author_user_id=ctx.user.id,
                note="Enquiry details updated.",
                is_internal=True,
            )
        )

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
        is_internal=payload.is_internal,
    )
    db.add(note)
    if (
        not payload.is_internal
        and enquiry.converted_student_id is None
        and enquiry.status != "lost"
    ):
        enquiry.status = "responded"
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
    if enquiry.converted_student_id is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This enquiry has already been converted into a student.",
        )
    if enquiry.status != "admission_interested":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Mark the enquiry as Admission Interested before creating an admission.",
        )

    existing_student = None
    if enquiry.user_id is not None:
        existing_student = db.execute(
            select(Student).where(
                Student.school_id == ctx.school_id,
                Student.user_id == enquiry.user_id,
            )
        ).scalar_one_or_none()

    if enquiry.email:
        matching_email_students = db.execute(
            select(Student.id, Student.user_id).where(
                Student.school_id == ctx.school_id,
                func.lower(Student.email) == enquiry.email.strip().lower(),
            )
        ).all()
        if any(
            existing_student is None
            or row.id != existing_student.id
            for row in matching_email_students
        ):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    "An admission already uses this email. Link the verified student account "
                    "to the existing admission before converting the enquiry."
                ),
            )

    if existing_student is not None:
        student = existing_student
    else:
        admission_no = f"STU-{uuid.uuid4().hex[:8].upper()}"
        student = Student(
            school_id=ctx.school_id,
            user_id=enquiry.user_id,
            admission_number=admission_no,
            full_name=enquiry.full_name,
            phone=enquiry.phone,
            email=enquiry.email,
            status=StudentStatus.INQUIRY.value,
            admission_status="admission_processing",
            notes=f"Converted from enquiry ({enquiry.source}). {enquiry.notes or ''}".strip(),
        )
        db.add(student)
        db.flush()
        db.add(
            StudentAdmissionEvent(
                school_id=ctx.school_id,
                student_id=student.id,
                actor_user_id=ctx.user.id,
                from_status="none",
                to_status="admission_processing",
                note=f"Created from enquiry {enquiry.id}.",
            )
        )

    enrollment_id: uuid.UUID | None = None
    target_course_id = payload.course_id or enquiry.interested_course_id
    if target_course_id is not None:
        course = db.execute(
            select(Course).where(
                Course.id == target_course_id,
                Course.school_id == ctx.school_id,
                Course.is_active.is_(True),
            )
        ).scalar_one_or_none()
        if course is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found.")
        if payload.assigned_instructor_id is not None:
            if not db.execute(
                select(Instructor.id).where(
                    Instructor.id == payload.assigned_instructor_id,
                    Instructor.school_id == ctx.school_id,
                    Instructor.is_active.is_(True),
                )
            ).first():
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND, detail="Instructor not found."
                )

        agreed = payload.agreed_fee if payload.agreed_fee is not None else Decimal(str(course.base_fee))
        enrollment = db.execute(
            select(Enrollment).where(
                Enrollment.school_id == ctx.school_id,
                Enrollment.student_id == student.id,
                Enrollment.course_id == course.id,
                Enrollment.status.in_(
                    [EnrollmentStatus.ACTIVE.value, EnrollmentStatus.PAUSED.value]
                ),
            )
        ).scalar_one_or_none()
        if enrollment is None:
            enrollment = Enrollment(
                school_id=ctx.school_id,
                student_id=student.id,
                course_id=course.id,
                assigned_instructor_id=payload.assigned_instructor_id,
                agreed_fee=agreed,
                completed_lessons=0,
                status=(
                    EnrollmentStatus.ACTIVE.value
                    if student.admission_status == "admitted"
                    and student.status == StudentStatus.ACTIVE.value
                    else EnrollmentStatus.PAUSED.value
                ),
            )
            db.add(enrollment)
            db.flush()
        enrollment_id = enrollment.id

    enquiry.status = "admission_interested"
    enquiry.converted_student_id = student.id
    db.add(
        EnquiryNote(
            school_id=ctx.school_id,
            enquiry_id=enquiry.id,
            author_user_id=ctx.user.id,
            note=f"Converted to student record ({student.admission_number}).",
            is_internal=True,
        )
    )
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This enquiry was converted by another request. Refresh and try again.",
        ) from exc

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
            else "Enquiry added as an admission pending school approval."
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
