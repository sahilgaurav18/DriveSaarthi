"""Public (unauthenticated) endpoints for landing-page school selection and enquiry capture."""

from __future__ import annotations

import re
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.rate_limit import client_ip, public_enquiry_limiter
from app.models.course import Course
from app.models.enquiry import Enquiry, EnquiryNote
from app.models.school import School
from app.schemas.enquiry import (
    PublicEnquiryCreate,
    PublicEnquiryResponse,
    PublicSchoolOption,
)
from app.schemas.student_portal import PublicCourseOption
from app.services.enquiry_routing import answer_from_school_data, sensitive_request_reason

router = APIRouter(prefix="/public", tags=["Public"])

_PHONE_DIGITS_RE = re.compile(r"\D+")


@router.get(
    "/schools",
    response_model=list[PublicSchoolOption],
    summary="List active driving schools for the public enquiry form (minimal safe fields only)",
)
def list_public_schools(
    db: Annotated[Session, Depends(get_db)],
) -> list[PublicSchoolOption]:
    rows = db.execute(
        select(School.id, School.name, School.slug, School.city)
        .where(School.is_active.is_(True))
        .order_by(School.created_at.asc())
        .limit(50)
    ).all()
    return [
        PublicSchoolOption(id=r.id, name=r.name, slug=r.slug, city=r.city)
        for r in rows
    ]


@router.get(
    "/schools/{school_id}/courses",
    response_model=list[PublicCourseOption],
    summary="List active courses offered by a driving school (read-only public catalog)",
)
def list_public_school_courses(
    school_id: str,
    db: Annotated[Session, Depends(get_db)],
) -> list[PublicCourseOption]:
    import uuid as _uuid

    try:
        parsed_school_id = _uuid.UUID(school_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Driving school not found.",
        ) from exc

    school_exists = db.execute(
        select(School.id).where(School.id == parsed_school_id, School.is_active.is_(True))
    ).first()
    if school_exists is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Driving school not found.",
        )

    rows = db.execute(
        select(Course)
        .where(Course.school_id == parsed_school_id, Course.is_active.is_(True))
        .order_by(Course.base_fee.asc(), Course.name.asc())
    ).scalars().all()
    return [
        PublicCourseOption(
            id=c.id,
            school_id=c.school_id,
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
        )
        for c in rows
    ]


@router.post(
    "/enquiries",
    response_model=PublicEnquiryResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit a public enquiry from the landing page directly into PostgreSQL",
)
def submit_public_enquiry(
    payload: PublicEnquiryCreate,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
) -> PublicEnquiryResponse:
    public_enquiry_limiter.check(f"pubenq:{client_ip(request)}")

    # Honeypot anti-spam trap: silently reject bots without persisting.
    if payload.website and payload.website.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid enquiry submission.",
        )

    digits = _PHONE_DIGITS_RE.sub("", payload.phone)
    if len(digits) < 10 or len(digits) > 15:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Enter a valid 10-digit mobile number.",
        )

    school: School | None = None
    if payload.school_id is not None:
        school = db.execute(
            select(School).where(School.id == payload.school_id, School.is_active.is_(True))
        ).scalar_one_or_none()
    elif payload.school_slug:
        school = db.execute(
            select(School).where(School.slug == payload.school_slug.strip().lower(), School.is_active.is_(True))
        ).scalar_one_or_none()
    else:
        school = db.execute(
            select(School).where(School.is_active.is_(True)).order_by(School.created_at.asc()).limit(1)
        ).scalar_one_or_none()

    if school is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Selected driving school is not available.",
        )

    matched_course_id = None
    course_label = (payload.course_name or "").strip()
    if course_label:
        matched_course_id = db.execute(
            select(Course.id)
            .where(
                Course.school_id == school.id,
                Course.is_active.is_(True),
                Course.name.ilike(course_label),
            )
            .limit(1)
        ).scalar_one_or_none()

    clean_notes = (payload.notes or "").strip()
    note_summary = clean_notes or "Online enquiry submitted from landing page."
    if course_label and matched_course_id is None:
        note_summary = f"Course interest: {course_label}. {note_summary}"

    enquiry = Enquiry(
        school_id=school.id,
        subject=course_label or None,
        full_name=payload.full_name.strip(),
        phone=digits,
        email=str(payload.email).lower() if payload.email else None,
        source="Website",
        interested_course_id=matched_course_id,
        status="new",
        follow_up_date=date.today(),
        notes=note_summary,
    )
    db.add(enquiry)
    db.flush()

    db.add(
        EnquiryNote(
            school_id=school.id,
            enquiry_id=enquiry.id,
            author_user_id=None,
            note=note_summary,
            follow_up_date=date.today(),
            is_internal=False,
        )
    )
    response_message = "Thank you! Your enquiry has been received and saved."
    approval_reason = sensitive_request_reason(course_label, clean_notes)
    if approval_reason:
        enquiry.owner_approval_status = "pending"
        enquiry.owner_approval_reason = approval_reason
        db.add(
            EnquiryNote(
                school_id=school.id,
                enquiry_id=enquiry.id,
                note=approval_reason,
                is_internal=True,
            )
        )
    else:
        answer = answer_from_school_data(
            db,
            school_id=school.id,
            course_id=matched_course_id,
            question=f"{course_label}\n{clean_notes}",
        )
        if answer:
            enquiry.status = "contacted"
            response_message = answer
            db.add(
                EnquiryNote(
                    school_id=school.id,
                    enquiry_id=enquiry.id,
                    note=answer,
                    is_internal=False,
                )
            )
    db.commit()
    db.refresh(enquiry)

    ref = f"ENQ-{str(enquiry.id).split('-')[0].upper()}"
    return PublicEnquiryResponse(
        id=enquiry.id,
        school_id=school.id,
        school_name=school.name,
        reference=ref,
        message=response_message,
    )
