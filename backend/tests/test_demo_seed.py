"""Tests for development-only synthetic demo seed, idempotency, isolation, and cleanup."""

from __future__ import annotations

import uuid
from decimal import Decimal

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.models.base import UserRole
from app.models.booking import Booking
from app.models.course import Course
from app.models.enquiry import Enquiry, EnquiryNote
from app.models.expense import Expense
from app.models.instructor import Instructor
from app.models.licence import LicenceApplication
from app.models.maintenance import MaintenanceRecord
from app.models.payment import Invoice, Payment
from app.models.progress import LessonProgress
from app.models.school import School, SchoolMember
from app.models.student import Enrollment, Student
from app.models.user import User
from app.models.vehicle import Vehicle
from app.services.demo_seed import SeedGuardError, cleanup_demo_data, seed_demo_data
from app.services.reports import build_dashboard_summary, build_revenue_report


def _make_school_with_owner(db: Session, slug: str, owner_email: str) -> tuple[School, User]:
    school = School(name=f"School {slug}", slug=slug, city="Pune", country="India", is_active=True)
    owner = User(
        auth_user_id=uuid.uuid4(),
        email=owner_email,
        full_name="Test Owner",
        is_active=True,
        is_super_admin=False,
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


def test_seed_blocks_production_environment(db_session: Session) -> None:
    school, owner = _make_school_with_owner(db_session, "prod-guard", "prod.owner@example.com")
    prod_cfg = Settings(ENVIRONMENT="production")
    with pytest.raises(SeedGuardError, match="production"):
        seed_demo_data(db_session, school_id=school.id, settings=prod_cfg)


def test_seed_requires_active_school_owner(db_session: Session) -> None:
    school = School(name="No Owner School", slug="no-owner", is_active=True)
    db_session.add(school)
    db_session.commit()
    dev_cfg = Settings(ENVIRONMENT="development")
    with pytest.raises(SeedGuardError, match="school_owner"):
        seed_demo_data(db_session, school_id=school.id, settings=dev_cfg)


def test_seed_relationships_idempotency_isolation_and_safe_cleanup(db_session: Session) -> None:
    dev_cfg = Settings(ENVIRONMENT="development")
    school_a, owner_a = _make_school_with_owner(db_session, "seed-a", "ownera@example.com")
    school_b, _ = _make_school_with_owner(db_session, "seed-b", "ownerb@example.com")

    # Real existing records in BOTH schools must never be modified or deleted.
    real_course_a = Course(
        school_id=school_a.id,
        name="Real Custom Course A",
        code="REAL-CRS-A",
        total_lessons=10,
        duration_days=20,
        lesson_duration_minutes=45,
        base_fee=Decimal("5000.00"),
        is_active=True,
    )
    real_course_b = Course(
        school_id=school_b.id,
        name="Real Course B",
        code="REAL-CRS-B",
        total_lessons=12,
        duration_days=25,
        lesson_duration_minutes=45,
        base_fee=Decimal("6000.00"),
        is_active=True,
    )
    db_session.add_all([real_course_a, real_course_b])
    db_session.commit()

    # Run 1 (dry run creates zero rows)
    dry = seed_demo_data(db_session, school_id=school_a.id, dry_run=True, settings=dev_cfg)
    assert dry.created["students"] == 6
    assert db_session.execute(select(Student).where(Student.school_id == school_a.id)).scalars().all() == []

    # Run 2 (real seed)
    s1 = seed_demo_data(db_session, school_id=school_a.id, owner_email=owner_a.email, settings=dev_cfg)
    assert s1.created["courses"] == 6
    assert s1.created["instructors"] == 6
    assert s1.created["staff_members"] == 5
    assert s1.created["vehicles"] == 6
    assert s1.created["students"] == 6
    assert s1.created["enrollments"] == 6
    assert s1.created["enquiries"] == 6
    assert s1.created["enquiry_notes"] == 6
    assert s1.created["bookings"] == 8
    assert s1.created["lesson_progress"] == 8
    assert s1.created["invoices"] == 6
    assert s1.created["payments"] == 8
    assert s1.created["expenses"] == 6
    assert s1.created["maintenance_records"] == 6
    assert s1.created["licence_applications"] == 6

    # Run 3 (idempotent re-run creates 0 duplicates)
    s2 = seed_demo_data(db_session, school_id=school_a.id, settings=dev_cfg)
    assert sum(s2.created.values()) == 0
    assert s2.skipped_existing["students"] == 6

    # Verify relationships & analytics consistency
    converted = db_session.execute(
        select(Enquiry).where(Enquiry.school_id == school_a.id, Enquiry.status == "converted")
    ).scalar_one()
    assert converted.converted_student_id is not None

    dash = build_dashboard_summary(db_session, school_id=school_a.id)
    rev = build_revenue_report(db_session, school_id=school_a.id)
    assert dash.total_students == 6
    assert dash.active_students == 4
    assert rev.total_collected > Decimal("0.00")
    assert rev.total_outstanding > Decimal("0.00")

    # School B remains isolated
    assert db_session.execute(select(Student).where(Student.school_id == school_b.id)).scalars().all() == []

    # Cleanup requires explicit confirmation
    with pytest.raises(SeedGuardError, match="confirmation"):
        cleanup_demo_data(db_session, school_id=school_a.id, confirm_cleanup=False, settings=dev_cfg)

    # Cleanup deletes ONLY synthetic batch records
    cleaned = cleanup_demo_data(db_session, school_id=school_a.id, confirm_cleanup=True, settings=dev_cfg)
    assert cleaned.deleted["students"] == 6
    assert cleaned.deleted["payments"] == 8
    assert cleaned.deleted["expenses"] == 6
    assert cleaned.deleted["maintenance_records"] == 6
    assert cleaned.deleted["licence_applications"] == 6
    assert cleaned.deleted["staff_members"] == 5

    # Real records, owner, and schools remain untouched!
    assert db_session.get(Course, real_course_a.id) is not None
    assert db_session.get(Course, real_course_b.id) is not None
    assert db_session.get(School, school_a.id) is not None
    assert db_session.get(User, owner_a.id) is not None
    assert db_session.execute(select(Student).where(Student.school_id == school_a.id)).scalars().all() == []
    assert db_session.execute(select(Payment).where(Payment.school_id == school_a.id)).scalars().all() == []
    assert db_session.execute(select(Invoice).where(Invoice.school_id == school_a.id)).scalars().all() == []
    assert db_session.execute(select(Booking).where(Booking.school_id == school_a.id)).scalars().all() == []
    assert db_session.execute(select(LessonProgress).where(LessonProgress.school_id == school_a.id)).scalars().all() == []
    assert db_session.execute(select(EnquiryNote).where(EnquiryNote.school_id == school_a.id)).scalars().all() == []
    assert db_session.execute(select(Enquiry).where(Enquiry.school_id == school_a.id)).scalars().all() == []
    assert db_session.execute(select(Enrollment).where(Enrollment.school_id == school_a.id)).scalars().all() == []
    assert db_session.execute(select(Vehicle).where(Vehicle.school_id == school_a.id)).scalars().all() == []
    assert db_session.execute(select(Instructor).where(Instructor.school_id == school_a.id)).scalars().all() == []
    assert db_session.execute(select(Expense).where(Expense.school_id == school_a.id)).scalars().all() == []
    assert db_session.execute(select(MaintenanceRecord).where(MaintenanceRecord.school_id == school_a.id)).scalars().all() == []
    assert db_session.execute(select(LicenceApplication).where(LicenceApplication.school_id == school_a.id)).scalars().all() == []

