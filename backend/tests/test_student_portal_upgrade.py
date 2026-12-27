"""Integration tests for the upgraded Student Portal & cross-portal synchronization."""

from __future__ import annotations

import uuid
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.base import (
    BookingStatus,
    EnrollmentStatus,
    NotificationCategory,
    UserRole,
)
from app.models.booking import Booking
from app.models.course import Course
from app.models.instructor import Instructor
from app.models.notification import Notification
from app.models.school import School, SchoolMember
from app.models.student import Enrollment, Student
from app.models.user import User

IST = ZoneInfo("Asia/Kolkata")


def _hdr(token_factory, uid: uuid.UUID, email: str, school_id: uuid.UUID | None = None) -> dict[str, str]:
    headers = {"Authorization": f"Bearer {token_factory(uid, email=email)}"}
    if school_id is not None:
        headers["X-School-Id"] = str(school_id)
    return headers


def _seed_portal_school(db: Session, slug: str = "sp-test") -> dict:
    owner_u = User(auth_user_id=uuid.uuid4(), email=f"own.{slug}@example.com", full_name="Owner SP", is_active=True)
    staff_u = User(auth_user_id=uuid.uuid4(), email=f"staff.{slug}@example.com", full_name="Staff SP", is_active=True)
    inst1_u = User(auth_user_id=uuid.uuid4(), email=f"inst1.{slug}@example.com", full_name="Assigned Inst", is_active=True)
    inst2_u = User(auth_user_id=uuid.uuid4(), email=f"inst2.{slug}@example.com", full_name="Other Inst", is_active=True)
    stu1_u = User(auth_user_id=uuid.uuid4(), email=f"stu1.{slug}@example.com", full_name="Meera Nair", is_active=True, registration_role="student")
    stu2_u = User(auth_user_id=uuid.uuid4(), email=f"stu2.{slug}@example.com", full_name="Other Student", is_active=True, registration_role="student")

    school = School(
        name=f"DriveSaarthi {slug}",
        slug=slug,
        city="Bengaluru",
        country="India",
        is_active=True,
        lesson_open_hour=6,
        lesson_close_hour=20,
        operating_timezone="Asia/Kolkata",
        late_cancel_hours=3,
        extra_lesson_fee=Decimal("400.00"),
        default_gst_rate=Decimal("18.00"),
    )
    other_school = School(
        name=f"Other {slug}",
        slug=f"{slug}-other",
        city="Mumbai",
        country="India",
        is_active=True,
    )
    db.add_all([school, other_school, owner_u, staff_u, inst1_u, inst2_u, stu1_u, stu2_u])
    db.flush()

    db.add_all([
        SchoolMember(school_id=school.id, user_id=owner_u.id, role=UserRole.SCHOOL_OWNER.value, is_active=True),
        SchoolMember(school_id=school.id, user_id=staff_u.id, role=UserRole.STAFF.value, is_active=True),
        SchoolMember(school_id=school.id, user_id=inst1_u.id, role=UserRole.INSTRUCTOR.value, is_active=True),
        SchoolMember(school_id=school.id, user_id=inst2_u.id, role=UserRole.INSTRUCTOR.value, is_active=True),
        SchoolMember(school_id=school.id, user_id=stu1_u.id, role=UserRole.STUDENT.value, is_active=True),
        SchoolMember(school_id=school.id, user_id=stu2_u.id, role=UserRole.STUDENT.value, is_active=True),
    ])

    inst1 = Instructor(
        school_id=school.id,
        user_id=inst1_u.id,
        employee_code=f"EMP1-{slug}",
        full_name="Rajesh Verma",
        email=inst1_u.email,
        phone="9811100001",
        gender="male",
        licence_number=f"SECRET-DL-{slug}",
        hourly_rate=Decimal("999.00"),
        working_hours={"shift_start": "06:00", "shift_end": "18:00", "days": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]},
        is_active=True,
    )
    inst2 = Instructor(
        school_id=school.id,
        user_id=inst2_u.id,
        employee_code=f"EMP2-{slug}",
        full_name="Unassigned Coach",
        email=inst2_u.email,
        phone="9811100002",
        gender="female",
        licence_number=f"OTHER-DL-{slug}",
        hourly_rate=Decimal("888.00"),
        is_active=True,
    )
    c_active = Course(
        school_id=school.id,
        name="LMV Complete 4-Wheeler",
        code=f"LMV-{slug}".upper(),
        description="Complete city & highway driving program",
        vehicle_category="four_wheeler",
        duration_days=30,
        total_lessons=10,
        lesson_duration_minutes=45,
        base_fee=Decimal("5000.00"),
        includes_licence_assistance=True,
        is_active=True,
    )
    c_extra = Course(
        school_id=school.id,
        name="Highway Refresher",
        code=f"REF-{slug}".upper(),
        description="Focused highway & night driving booster",
        vehicle_category="refresher",
        duration_days=10,
        total_lessons=5,
        lesson_duration_minutes=60,
        base_fee=Decimal("2000.00"),
        is_active=True,
    )
    c_inactive = Course(
        school_id=school.id,
        name="Archived Course",
        code=f"ARC-{slug}".upper(),
        vehicle_category="custom",
        duration_days=10,
        total_lessons=5,
        lesson_duration_minutes=45,
        base_fee=Decimal("1000.00"),
        is_active=False,
    )
    stu1 = Student(
        school_id=school.id,
        user_id=stu1_u.id,
        admission_number=f"DS-{slug}-001",
        full_name="Meera Nair",
        email=stu1_u.email,
        phone="9822200001",
        status="active",
        admission_status="admitted",
    )
    stu2 = Student(
        school_id=school.id,
        user_id=stu2_u.id,
        admission_number=f"DS-{slug}-002",
        full_name="Other Student",
        email=stu2_u.email,
        phone="9822200002",
        status="active",
        admission_status="admitted",
    )
    other_stu = Student(
        school_id=other_school.id,
        admission_number=f"OTH-{slug}-001",
        full_name="Cross Tenant Student",
        phone="9833300001",
        status="active",
        admission_status="admitted",
    )
    db.add_all([inst1, inst2, c_active, c_extra, c_inactive, stu1, stu2, other_stu])
    db.flush()

    completed_enr = Enrollment(
        school_id=school.id,
        student_id=stu1.id,
        course_id=c_active.id,
        assigned_instructor_id=inst1.id,
        start_date=date.today() - timedelta(days=30),
        target_completion_date=date.today(),
        agreed_fee=Decimal("5000.00"),
        completed_lessons=10,
        status=EnrollmentStatus.COMPLETED.value,
    )
    db.add(completed_enr)
    db.flush()

    past_start = datetime.combine(date.today() - timedelta(days=2), time(9, 0), tzinfo=IST).astimezone(timezone.utc)
    booking = Booking(
        school_id=school.id,
        student_id=stu1.id,
        enrollment_id=completed_enr.id,
        instructor_id=inst1.id,
        scheduled_start=past_start,
        scheduled_end=past_start + timedelta(minutes=45),
        status=BookingStatus.SCHEDULED.value,
    )
    db.add(booking)
    db.commit()

    return {
        "school": school,
        "other_school": other_school,
        "owner_u": owner_u,
        "staff_u": staff_u,
        "inst1_u": inst1_u,
        "inst2_u": inst2_u,
        "stu1_u": stu1_u,
        "stu2_u": stu2_u,
        "inst1": inst1,
        "inst2": inst2,
        "c_active": c_active,
        "c_extra": c_extra,
        "c_inactive": c_inactive,
        "stu1": stu1,
        "stu2": stu2,
        "other_stu": other_stu,
        "booking": booking,
    }


def test_student_portal_overview_purchase_payment_sync_and_rbac(
    client: TestClient,
    db_session: Session,
    token_factory,
) -> None:
    d = _seed_portal_school(db_session, "sync1")
    school_id = d["school"].id
    owner_h = _hdr(token_factory, d["owner_u"].auth_user_id, d["owner_u"].email, school_id)
    staff_h = _hdr(token_factory, d["staff_u"].auth_user_id, d["staff_u"].email, school_id)
    inst1_h = _hdr(token_factory, d["inst1_u"].auth_user_id, d["inst1_u"].email, school_id)
    stu1_h = _hdr(token_factory, d["stu1_u"].auth_user_id, d["stu1_u"].email, school_id)
    stu2_h = _hdr(token_factory, d["stu2_u"].auth_user_id, d["stu2_u"].email, school_id)

    # 1. Public courses catalog only shows active courses for requested school
    pub = client.get(f"/api/v1/public/schools/{school_id}/courses")
    assert pub.status_code == 200
    pub_codes = {c["code"] for c in pub.json()}
    assert d["c_active"].code in pub_codes
    assert d["c_extra"].code in pub_codes
    assert d["c_inactive"].code not in pub_codes

    # 2. Student overview returns canonical data & certificate for completed enrollment
    ov = client.get("/api/v1/students/me/overview", headers=stu1_h)
    assert ov.status_code == 200, ov.text
    body = ov.json()
    assert body["student"]["id"] == str(d["stu1"].id)
    assert body["stats"]["completed_courses"] == 1
    assert body["stats"]["certificates_earned"] == 1
    assert len(body["certificates"]) == 1
    assert len(body["instructors"]) == 1
    assert body["instructors"][0]["full_name"] == "Rajesh Verma"

    # 3. Student sees only assigned instructor via /instructors and sensitive fields are redacted
    inst_list = client.get("/api/v1/instructors", headers=stu1_h)
    assert inst_list.status_code == 200
    assert inst_list.json()["total"] == 1
    item = inst_list.json()["items"][0]
    assert item["id"] == str(d["inst1"].id)
    assert item["licence_number"] == "VERIFIED"
    assert item["employee_code"] == "ASSIGNED"
    assert Decimal(str(item["hourly_rate"])) == Decimal("0.00")
    # Unassigned instructor is hidden
    assert client.get(f"/api/v1/instructors/{d['inst2'].id}", headers=stu1_h).status_code == 404

    # 4. Student cannot tamper with booking status/instructor/notes via PATCH /bookings/{id}
    tamper = client.patch(
        f"/api/v1/bookings/{d['booking'].id}",
        json={"status": "completed"},
        headers=stu1_h,
    )
    assert tamper.status_code == 403

    # 5. Cross-tenant notification injection rejected
    bad_notif = client.post(
        "/api/v1/notifications",
        json={
            "student_id": str(d["other_stu"].id),
            "title": "Bad",
            "message": "Should fail",
        },
        headers=owner_h,
    )
    assert bad_notif.status_code == 404

    # 6. Course order creates PAUSED enrollment + ISSUED GST invoice + notifications (never paid by frontend)
    order = client.post(
        "/api/v1/students/me/course-orders",
        json={
            "course_id": str(d["c_extra"].id),
            "preferred_instructor_id": str(d["inst1"].id),
            "notes": "Weekend batch preferred",
        },
        headers=stu1_h,
    )
    assert order.status_code == 201, order.text
    order_body = order.json()
    assert order_body["duplicate_prevented"] is False
    assert order_body["enrollment"]["status"] == "paused"
    assert order_body["enrollment"]["display_status"] == "pending_payment"
    assert order_body["enrollment"]["payment_status"] == "unpaid"
    invoice_id = order_body["invoice"]["id"]
    total_due = order_body["invoice"]["total_amount"]
    assert Decimal(str(total_due)) == Decimal("2360.00")  # 2000 + 18% GST

    # Duplicate order is prevented cleanly
    dup = client.post(
        "/api/v1/students/me/course-orders",
        json={"course_id": str(d["c_extra"].id)},
        headers=stu1_h,
    )
    assert dup.status_code == 201
    assert dup.json()["duplicate_prevented"] is True
    assert dup.json()["enrollment"]["id"] == order_body["enrollment"]["id"]

    # 7. Owner & Staff see the student & invoice immediately
    staff_inv = client.get(f"/api/v1/payments/invoices?student_id={d['stu1'].id}", headers=staff_h)
    assert staff_inv.status_code == 200
    assert any(i["id"] == invoice_id for i in staff_inv.json()["items"])

    # 8. Backend payment verification activates the enrollment & notifies Student, Instructor, Owner
    pay = client.post(
        "/api/v1/payments",
        json={
            "student_id": str(d["stu1"].id),
            "invoice_id": invoice_id,
            "amount": str(total_due),
            "method": "upi",
            "status": "completed",
            "transaction_reference": "UPI-SYNC-001",
            "idempotency_key": "idem-sync-001",
        },
        headers=owner_h,
    )
    assert pay.status_code == 201, pay.text
    payment_id = pay.json()["id"]

    # Replay is idempotent and does not duplicate notifications
    notif_count_before = db_session.execute(
        select(Notification).where(Notification.school_id == school_id)
    ).scalars().all()
    replay = client.post(
        "/api/v1/payments",
        json={
            "student_id": str(d["stu1"].id),
            "invoice_id": invoice_id,
            "amount": str(total_due),
            "method": "upi",
            "status": "completed",
            "transaction_reference": "UPI-SYNC-001",
            "idempotency_key": "idem-sync-001",
        },
        headers=owner_h,
    )
    assert replay.status_code == 200
    assert replay.headers.get("X-Idempotent-Replay") == "true"
    notif_count_after = db_session.execute(
        select(Notification).where(Notification.school_id == school_id)
    ).scalars().all()
    assert len(notif_count_after) == len(notif_count_before)

    # Student portal immediately reflects active paid enrollment
    ov_after = client.get("/api/v1/students/me/overview", headers=stu1_h).json()
    new_enr = next(e for e in ov_after["enrollments"] if e["id"] == order_body["enrollment"]["id"])
    assert new_enr["status"] == "active"
    assert new_enr["display_status"] == "active"
    assert new_enr["payment_status"] == "paid"
    assert Decimal(str(new_enr["balance_due"])) == Decimal("0.00")

    # Instructor portal sees the assigned student & activation notification
    inst_students = client.get("/api/v1/students", headers=inst1_h)
    assert inst_students.status_code == 200
    assert any(s["id"] == str(d["stu1"].id) for s in inst_students.json()["items"])
    inst_notifs = client.get("/api/v1/notifications", headers=inst1_h)
    assert any("New Active Student Assigned" in n["title"] for n in inst_notifs.json()["items"])

    # Receipt endpoint works for owning student and rejects other student
    rcp = client.get(f"/api/v1/students/me/receipts/{payment_id}", headers=stu1_h)
    assert rcp.status_code == 200
    assert rcp.json()["course_name"] == "Highway Refresher"
    assert rcp.json()["payment"]["transaction_reference"] == "UPI-SYNC-001"
    assert client.get(f"/api/v1/students/me/receipts/{payment_id}", headers=stu2_h).status_code == 404
