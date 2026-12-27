"""Verification tests for the isolated 35-student synthetic demo dataset (dsdemo-v2)."""

from __future__ import annotations

import uuid
from decimal import Decimal

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.models.base import EnrollmentStatus, PaymentStatus, UserRole
from app.models.course import Course
from app.models.instructor import Instructor
from app.models.notification import Notification
from app.models.payment import Payment
from app.models.school import School, SchoolMember
from app.models.student import Enrollment, Student
from app.models.user import User
from app.services.demo_seed import SeedGuardError
from app.services.demo_seed_v2 import SEED_V2_BATCH_ID, cleanup_demo_v2, seed_demo_v2


def _make_school(db: Session, slug: str) -> tuple[School, User]:
    school = School(name=f"Demo School {slug}", slug=slug, city="Pune", country="India", is_active=True)
    owner = User(
        auth_user_id=uuid.uuid4(),
        email=f"owner.{slug}@example.com",
        full_name="Demo Owner",
        is_active=True,
    )
    db.add_all([school, owner])
    db.flush()
    db.add(
        SchoolMember(
            school_id=school.id,
            user_id=owner.id,
            role=UserRole.SCHOOL_OWNER.value,
            is_active=True,
        )
    )
    db.commit()
    return school, owner


def test_demo_v2_blocks_production(db_session: Session) -> None:
    school, _ = _make_school(db_session, "v2-prod")
    with pytest.raises(SeedGuardError, match="production"):
        seed_demo_v2(db_session, school_id=school.id, settings=Settings(ENVIRONMENT="production"))


def test_demo_v2_35_students_distribution_idempotency_and_cleanup(db_session: Session) -> None:
    dev_cfg = Settings(ENVIRONMENT="development")
    school, owner = _make_school(db_session, "v2-dev")

    # Existing real record must never be modified or deleted by demo_v2
    real_course = Course(
        school_id=school.id,
        name="Real School Course",
        code="REAL-V2-01",
        total_lessons=15,
        duration_days=25,
        lesson_duration_minutes=45,
        base_fee=Decimal("6500.00"),
        is_active=True,
    )
    real_student = Student(
        school_id=school.id,
        admission_number="REAL-ADM-001",
        full_name="Real Existing Student",
        phone="9876543210",
        status="active",
        admission_status="admitted",
    )
    db_session.add_all([real_course, real_student])
    db_session.commit()

    # Dry run writes nothing
    dry = seed_demo_v2(db_session, school_id=school.id, dry_run=True, settings=dev_cfg)
    assert dry.created["students"] == 35
    assert db_session.execute(select(Student).where(Student.school_id == school.id)).scalars().all() == [real_student]

    # Seed writes 35 synthetic students alongside the untouched real student
    s1 = seed_demo_v2(db_session, school_id=school.id, owner_email=owner.email, settings=dev_cfg)
    assert s1.created["students"] == 35
    assert s1.created["enrollments"] == 35
    assert s1.created["invoices"] == 35
    assert s1.created["payments"] == 35
    assert s1.created["notifications"] == 35
    assert s1.reused["courses"] == 1
    assert s1.created["instructors"] == 4
    assert s1.created["staff_members"] == 3

    # Exact distribution checks
    assert s1.distribution["enrollment_active"] == 18
    assert s1.distribution["enrollment_pending"] == 5
    assert s1.distribution["enrollment_completed"] == 6
    assert s1.distribution["enrollment_awaiting_payment"] == 3
    assert s1.distribution["enrollment_cancelled"] == 3

    # Verify all 35 synthetic emails & admission numbers are unique
    demo_students = [
        st for st in db_session.execute(select(Student).where(Student.school_id == school.id)).scalars().all()
        if st.id != real_student.id
    ]
    assert len(demo_students) == 35
    assert len({st.email for st in demo_students}) == 35
    assert len({st.admission_number for st in demo_students}) == 35

    # Completed enrollments strictly have 100% completed lessons
    completed_enrs = db_session.execute(
        select(Enrollment).where(
            Enrollment.school_id == school.id,
            Enrollment.status == EnrollmentStatus.COMPLETED.value,
        )
    ).scalars().all()
    assert len(completed_enrs) == 6
    for enr in completed_enrs:
        assert enr.completed_lessons == real_course.total_lessons

    # Payment scenarios present (completed, pending, failed, refunded)
    pay_statuses = {
        p.status for p in db_session.execute(select(Payment).where(Payment.school_id == school.id)).scalars().all()
    }
    assert {
        PaymentStatus.COMPLETED.value,
        PaymentStatus.PENDING.value,
        PaymentStatus.FAILED.value,
        PaymentStatus.REFUNDED.value,
    }.issubset(pay_statuses)

    # Notifications explicitly tagged with is_demo=True & batch_id='dsdemo-v2'
    notifs = db_session.execute(select(Notification).where(Notification.school_id == school.id)).scalars().all()
    assert len(notifs) == 35
    assert all((n.metadata_json or {}).get("is_demo") is True for n in notifs)
    assert all((n.metadata_json or {}).get("batch_id") == SEED_V2_BATCH_ID for n in notifs)

    # Instructors & staff all exist
    assert len(db_session.execute(select(Instructor).where(Instructor.school_id == school.id)).scalars().all()) >= 4

    # Idempotency check
    s2 = seed_demo_v2(db_session, school_id=school.id, settings=dev_cfg)
    assert sum(s2.created.values()) == 0
    assert s2.skipped_existing["students"] == 35

    # Safe cleanup removes ONLY dsdemo-v2 records, leaving real records intact
    cleaned = cleanup_demo_v2(db_session, school_id=school.id, confirm_cleanup=True, settings=dev_cfg)
    assert cleaned.deleted["students"] == 35
    assert cleaned.deleted["notifications"] == 35
    assert db_session.get(Student, real_student.id) is not None
    assert db_session.get(Course, real_course.id) is not None
    assert db_session.get(School, school.id) is not None
    assert db_session.get(User, owner.id) is not None
