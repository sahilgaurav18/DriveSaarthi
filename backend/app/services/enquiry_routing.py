"""Safe routing for student enquiries using persisted school data only."""

from __future__ import annotations

import re
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.course import Course
from app.models.school import School

_SENSITIVE_REQUEST = re.compile(
    r"\b(discount|concession|refund|special payment|payment terms|waiv(?:e|er)|exception)\b",
    re.IGNORECASE,
)
_FEE_QUESTION = re.compile(r"\b(fee|fees|price|pricing|cost|how much)\b", re.IGNORECASE)
_TIME_QUESTION = re.compile(
    r"\b(time|timing|timings|hours|schedule|booking window)\b",
    re.IGNORECASE,
)
_LOCATION_QUESTION = re.compile(r"\b(location|address|where)\b", re.IGNORECASE)
_CONTACT_QUESTION = re.compile(r"\b(contact|phone|call|email)\b", re.IGNORECASE)


def sensitive_request_reason(subject: str, message: str) -> str | None:
    combined = f"{subject}\n{message}".strip()
    match = _SENSITIVE_REQUEST.search(combined)
    if match is None:
        return None
    return f"Owner approval requested for a sensitive {match.group(0).lower()} decision."


def answer_from_school_data(
    db: Session,
    *,
    school_id: uuid.UUID,
    course_id: uuid.UUID | None,
    question: str,
) -> str | None:
    """Answer only facts represented in active school/course database fields."""
    school = db.execute(
        select(School).where(School.id == school_id, School.is_active.is_(True))
    ).scalar_one_or_none()
    if school is None:
        return None

    if _FEE_QUESTION.search(question):
        course = None
        if course_id is not None:
            course = db.execute(
                select(Course).where(
                    Course.id == course_id,
                    Course.school_id == school_id,
                    Course.is_active.is_(True),
                )
            ).scalar_one_or_none()
        if course is None:
            active_courses = db.execute(
                select(Course).where(
                    Course.school_id == school_id,
                    Course.is_active.is_(True),
                )
            ).scalars().all()
            matching = [
                candidate
                for candidate in active_courses
                if candidate.name.casefold() in question.casefold()
            ]
            if len(matching) == 1:
                course = matching[0]
        if course is not None:
            return (
                f"{course.name} has a published base fee of INR {course.base_fee}. "
                "Ask school staff to confirm any applicable taxes or government fees."
            )

    if _TIME_QUESTION.search(question):
        return (
            f"The school lesson booking window is {school.lesson_open_hour:02d}:00–"
            f"{school.lesson_close_hour:02d}:00 ({school.operating_timezone}). "
            "Specific available slots are confirmed by school staff."
        )

    if _LOCATION_QUESTION.search(question):
        address = ", ".join(
            value
            for value in (school.address, school.city, school.state, school.pincode)
            if value
        )
        if address:
            return f"{school.name} is located at {address}."

    if _CONTACT_QUESTION.search(question):
        contacts = []
        if school.phone:
            contacts.append(f"phone {school.phone}")
        if school.email:
            contacts.append(f"email {school.email}")
        if contacts:
            return f"Contact {school.name} via {' or '.join(contacts)}."

    return None
