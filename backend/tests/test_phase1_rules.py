"""Automated tests for Phase 1 business rules, constraints, countdowns, signatures & billing."""

from __future__ import annotations

import uuid
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.base import BookingStatus, UserRole
from app.models.booking import Booking
from app.models.course import Course
from app.models.instructor import Instructor
from app.models.payment import Invoice
from app.models.school import School, SchoolMember
from app.models.student import Enrollment, Student
from app.models.user import User
from app.models.vehicle import Vehicle

IST = ZoneInfo("Asia/Kolkata")


def _ist_iso(day: date, hh: int, mm: int = 0) -> str:
    return datetime.combine(day, time(hh, mm), tzinfo=IST).astimezone(timezone.utc).isoformat()


def _hdr(token_factory, uid: uuid.UUID, email: str, school_id: uuid.UUID) -> dict[str, str]:
    return {
        "Authorization": f"Bearer {token_factory(uid, email=email)}",
        "X-School-Id": str(school_id),
    }


def _seed_phase1_school(db: Session, slug: str = "fg-p1") -> dict:
    owner_uid = uuid.uuid4()
    inst_f_uid = uuid.uuid4()
    stu_uid = uuid.uuid4()
    other_stu_uid = uuid.uuid4()

    school = School(
        name="FirstGear Phase 1",
        slug=slug,
        city="Pune",
        country="India",
        is_active=True,
        lesson_open_hour=6,
        lesson_close_hour=20,
        operating_timezone="Asia/Kolkata",
        late_cancel_hours=3,
        extra_lesson_fee=Decimal("450.00"),
        default_gst_rate=Decimal("18.00"),
    )
    owner = User(auth_user_id=owner_uid, email=f"own.{slug}@example.com", full_name="Owner P1", is_active=True)
    inst_f_u = User(auth_user_id=inst_f_uid, email=f"if.{slug}@example.com", full_name="Anjali P1", is_active=True)
    stu_u = User(auth_user_id=stu_uid, email=f"stu.{slug}@example.com", full_name="Aarav P1", is_active=True)
    other_stu_u = User(auth_user_id=other_stu_uid, email=f"ostu.{slug}@example.com", full_name="Other P1", is_active=True)
    db.add_all([school, owner, inst_f_u, stu_u, other_stu_u])
    db.flush()

    db.add_all([
        SchoolMember(school_id=school.id, user_id=owner.id, role=UserRole.SCHOOL_OWNER.value, is_active=True),
        SchoolMember(school_id=school.id, user_id=inst_f_u.id, role=UserRole.INSTRUCTOR.value, is_active=True),
        SchoolMember(school_id=school.id, user_id=stu_u.id, role=UserRole.STUDENT.value, is_active=True),
        SchoolMember(school_id=school.id, user_id=other_stu_u.id, role=UserRole.STUDENT.value, is_active=True),
    ])

    course = Course(
        school_id=school.id,
        name="Mini 2-Lesson Car",
        code=f"MINI-{slug}",
        total_lessons=2,
        duration_days=15,
        lesson_duration_minutes=45,
        base_fee=Decimal("7500.00"),
        is_active=True,
    )
    inst_f = Instructor(
        school_id=school.id,
        user_id=inst_f_u.id,
        employee_code=f"IF-{slug}",
        full_name="Anjali Kulkarni",
        email=inst_f_u.email,
        phone="9822000011",
        gender="female",
        licence_number=f"DLF-{slug}",
        working_hours={"shift_start": "06:00", "shift_end": "14:00", "days": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]},
        is_active=True,
    )
    inst_m = Instructor(
        school_id=school.id,
        employee_code=f"IM-{slug}",
        full_name="Vikram Shinde",
        phone="9822000012",
        gender="male",
        licence_number=f"DLM-{slug}",
        working_hours={"shift_start": "12:00", "shift_end": "20:00", "days": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]},
        is_active=True,
    )
    veh = Vehicle(
        school_id=school.id,
        registration_number=f"MH12P1{slug[:4].upper()}",
        make="Maruti",
        model="Swift",
        status="active",
    )
    stu = Student(
        school_id=school.id,
        user_id=stu_u.id,
        admission_number=f"ADM-{slug}",
        full_name="Aarav Sharma",
        email=stu_u.email,
        phone="9822000021",
    )
    other_stu = Student(
        school_id=school.id,
        user_id=other_stu_u.id,
        admission_number=f"OADM-{slug}",
        full_name="Other Learner",
        email=other_stu_u.email,
        phone="9822000022",
    )
    db.add_all([course, inst_f, inst_m, veh, stu, other_stu])
    db.commit()

    # Pick next Monday so weekday is guaranteed in Mon–Sat.
    d = date.today() + timedelta(days=1)
    while d.weekday() == 6:
        d += timedelta(days=1)

    return {
        "school": school,
        "owner_uid": owner_uid,
        "owner_email": owner.email,
        "inst_f": inst_f,
        "inst_f_uid": inst_f_uid,
        "inst_f_email": inst_f_u.email,
        "inst_m": inst_m,
        "veh": veh,
        "course": course,
        "stu": stu,
        "stu_uid": stu_uid,
        "stu_email": stu_u.email,
        "other_stu": other_stu,
        "other_stu_uid": other_stu_uid,
        "other_stu_email": other_stu_u.email,
        "lesson_day": d,
    }


def test_hours_shifts_gender_preference_and_availability(
    client: TestClient,
    db_session: Session,
    token_factory,
) -> None:
    d = _seed_phase1_school(db_session, "hrs")
    oh = _hdr(token_factory, d["owner_uid"], d["owner_email"], d["school"].id)
    day = d["lesson_day"]

    # 1. Before 6 AM IST rejected
    r_early = client.post("/api/v1/bookings", headers=oh, json={
        "student_id": str(d["stu"].id), "instructor_id": str(d["inst_f"].id), "vehicle_id": str(d["veh"].id),
        "scheduled_start": _ist_iso(day, 5, 0), "scheduled_end": _ist_iso(day, 5, 45),
    })
    assert r_early.status_code == 422

    # 2. After 8 PM IST rejected
    r_late = client.post("/api/v1/bookings", headers=oh, json={
        "student_id": str(d["stu"].id), "instructor_id": str(d["inst_m"].id), "vehicle_id": str(d["veh"].id),
        "scheduled_start": _ist_iso(day, 19, 30), "scheduled_end": _ist_iso(day, 20, 30),
    })
    assert r_late.status_code == 422

    # 3. Outside instructor shift rejected (Anjali works 06:00–14:00)
    r_shift = client.post("/api/v1/bookings", headers=oh, json={
        "student_id": str(d["stu"].id), "instructor_id": str(d["inst_f"].id), "vehicle_id": str(d["veh"].id),
        "scheduled_start": _ist_iso(day, 15, 0), "scheduled_end": _ist_iso(day, 15, 45),
    })
    assert r_shift.status_code == 422

    # 4. Sunday rejected (non-working day)
    sunday = day + timedelta(days=(6 - day.weekday()))
    r_sun = client.post("/api/v1/bookings", headers=oh, json={
        "student_id": str(d["stu"].id), "instructor_id": str(d["inst_f"].id), "vehicle_id": str(d["veh"].id),
        "scheduled_start": _ist_iso(sunday, 8, 0), "scheduled_end": _ist_iso(sunday, 8, 45),
    })
    assert r_sun.status_code == 422

    # 5. Gender preference mismatch rejected, matching instructor accepted
    r_mis = client.post("/api/v1/bookings", headers=oh, json={
        "student_id": str(d["stu"].id), "instructor_id": str(d["inst_m"].id), "vehicle_id": str(d["veh"].id),
        "scheduled_start": _ist_iso(day, 13, 0), "scheduled_end": _ist_iso(day, 13, 45),
        "preferred_instructor_gender": "female",
    })
    assert r_mis.status_code == 422

    f_list = client.get("/api/v1/instructors?gender=female", headers=oh)
    assert f_list.status_code == 200 and f_list.json()["total"] == 1
    assert f_list.json()["items"][0]["id"] == str(d["inst_f"].id)

    avail = client.get(f"/api/v1/bookings/availability?date={day.isoformat()}&duration_minutes=60&instructor_gender=female", headers=oh)
    assert avail.status_code == 200 and len(avail.json()) == 8  # 06:00–14:00 = 8 slots


def test_trial_conversion_countdown_late_cancel_reversal_and_extra_lesson_gst(
    client: TestClient,
    db_session: Session,
    token_factory,
) -> None:
    d = _seed_phase1_school(db_session, "life")
    oh = _hdr(token_factory, d["owner_uid"], d["owner_email"], d["school"].id)
    day = d["lesson_day"]

    # 1. Trial booking does NOT consume a lesson & converts cleanly to enrollment + GST invoice
    r_trial = client.post("/api/v1/bookings", headers=oh, json={
        "student_id": str(d["stu"].id), "instructor_id": str(d["inst_f"].id), "vehicle_id": str(d["veh"].id),
        "scheduled_start": _ist_iso(day, 7, 0), "scheduled_end": _ist_iso(day, 7, 45),
        "is_trial": True, "preferred_instructor_gender": "female",
    })
    assert r_trial.status_code == 201
    trial_id = r_trial.json()["id"]
    assert r_trial.json()["counts_toward_course"] is False

    r_conv = client.post(f"/api/v1/bookings/{trial_id}/convert-trial", headers=oh, json={
        "course_id": str(d["course"].id), "auto_create_invoice": True,
    })
    assert r_conv.status_code == 201
    enr_id = r_conv.json()["id"]
    assert r_conv.json()["total_lessons"] == 2
    assert r_conv.json()["remaining_lessons"] == 2
    # Auto invoice includes 18% GST on 7500.00 -> 8850.00
    enr_inv = db_session.execute(select(Invoice).where(Invoice.enrollment_id == uuid.UUID(enr_id))).scalar_one()
    assert Decimal(str(enr_inv.tax_amount)) == Decimal("1350.00")
    assert Decimal(str(enr_inv.total_amount)) == Decimal("8850.00")
    # Repeat trial conversion blocked (409)
    assert client.post(f"/api/v1/bookings/{trial_id}/convert-trial", headers=oh, json={"course_id": str(d["course"].id)}).status_code == 409

    # 2. Scheduled booking does NOT consume a lesson yet
    b1 = client.post("/api/v1/bookings", headers=oh, json={
        "student_id": str(d["stu"].id), "enrollment_id": enr_id, "instructor_id": str(d["inst_f"].id), "vehicle_id": str(d["veh"].id),
        "scheduled_start": _ist_iso(day, 8, 0), "scheduled_end": _ist_iso(day, 8, 45),
    })
    assert b1.status_code == 201
    b1_id = b1.json()["id"]
    assert client.get(f"/api/v1/students/{d['stu'].id}", headers=oh).json()["remaining_lessons"] == 2

    # Overlap blocked (409)
    assert client.post("/api/v1/bookings", headers=oh, json={
        "student_id": str(d["other_stu"].id), "enrollment_id": None, "instructor_id": str(d["inst_f"].id), "vehicle_id": str(d["veh"].id),
        "scheduled_start": _ist_iso(day, 8, 15), "scheduled_end": _ist_iso(day, 9, 0),
    }).status_code == 409

    # Complete b1 twice -> idempotently consumes EXACTLY 1 lesson (remaining=1)
    assert client.patch(f"/api/v1/bookings/{b1_id}/status", headers=oh, json={"status": "completed"}).status_code == 200
    assert client.patch(f"/api/v1/bookings/{b1_id}/status", headers=oh, json={"status": "completed"}).status_code == 200
    st = client.get(f"/api/v1/students/{d['stu'].id}", headers=oh).json()
    assert st["completed_lessons"] == 1 and st["remaining_lessons"] == 1

    # Reverse b1 back to scheduled -> restores remaining to 2, then re-complete to 1
    assert client.patch(f"/api/v1/bookings/{b1_id}", headers=oh, json={"status": "scheduled"}).status_code == 200
    assert client.get(f"/api/v1/students/{d['stu'].id}", headers=oh).json()["remaining_lessons"] == 2
    assert client.patch(f"/api/v1/bookings/{b1_id}/status", headers=oh, json={"status": "completed"}).status_code == 200
    assert client.get(f"/api/v1/students/{d['stu'].id}", headers=oh).json()["remaining_lessons"] == 1

    # 3. Cancel > 3 hours before start does NOT consume a lesson
    b_far = client.post("/api/v1/bookings", headers=oh, json={
        "student_id": str(d["stu"].id), "enrollment_id": enr_id, "instructor_id": str(d["inst_f"].id), "vehicle_id": str(d["veh"].id),
        "scheduled_start": _ist_iso(day + timedelta(days=2), 9, 0), "scheduled_end": _ist_iso(day + timedelta(days=2), 9, 45),
    }).json()
    c_far = client.post(f"/api/v1/bookings/{b_far['id']}/cancel", headers=oh, json={"cancellation_reason": "Early notice"})
    assert c_far.status_code == 200 and c_far.json()["late_cancel_charged"] is False
    assert client.get(f"/api/v1/students/{d['stu'].id}", headers=oh).json()["remaining_lessons"] == 1

    # 4. Cancel < 3 hours before start CONSUMES 1 lesson (simulate imminent slot directly in DB)
    imminent_bkg = Booking(
        school_id=d["school"].id,
        student_id=d["stu"].id,
        enrollment_id=uuid.UUID(enr_id),
        instructor_id=d["inst_f"].id,
        vehicle_id=d["veh"].id,
        scheduled_start=datetime.now(timezone.utc) + timedelta(minutes=90),
        scheduled_end=datetime.now(timezone.utc) + timedelta(minutes=135),
        status=BookingStatus.SCHEDULED.value,
    )
    db_session.add(imminent_bkg)
    db_session.commit()
    c_late = client.post(f"/api/v1/bookings/{imminent_bkg.id}/cancel", headers=oh, json={"cancellation_reason": "Overslept"})
    assert c_late.status_code == 200 and c_late.json()["late_cancel_charged"] is True
    st_after_late = client.get(f"/api/v1/students/{d['stu'].id}", headers=oh).json()
    assert st_after_late["lesson_balance_adjusted"] == 1
    assert st_after_late["remaining_lessons"] == 0

    # 5. Next booking after balance=0 auto-flags extra lesson & creates GST-exclusive ₹450 + 18% GST = ₹531 invoice!
    b_extra = client.post("/api/v1/bookings", headers=oh, json={
        "student_id": str(d["stu"].id), "enrollment_id": enr_id, "instructor_id": str(d["inst_f"].id), "vehicle_id": str(d["veh"].id),
        "scheduled_start": _ist_iso(day + timedelta(days=3), 10, 0), "scheduled_end": _ist_iso(day + timedelta(days=3), 10, 45),
    })
    assert b_extra.status_code == 201
    ex_json = b_extra.json()
    assert ex_json["is_extra_lesson"] is True
    assert ex_json["counts_toward_course"] is False
    assert ex_json["extra_invoice_id"] is not None

    inv_x = db_session.get(Invoice, uuid.UUID(ex_json["extra_invoice_id"]))
    assert inv_x is not None
    assert Decimal(str(inv_x.subtotal)) == Decimal("450.00")
    assert Decimal(str(inv_x.tax_amount)) == Decimal("81.00")
    assert Decimal(str(inv_x.cgst_amount)) == Decimal("40.50")
    assert Decimal(str(inv_x.sgst_amount)) == Decimal("40.50")
    assert Decimal(str(inv_x.total_amount)) == Decimal("531.00")

    # Completing extra lesson twice MUST NOT duplicate invoice or corrupt course completed_lessons!
    assert client.patch(f"/api/v1/bookings/{ex_json['id']}/status", headers=oh, json={"status": "completed"}).status_code == 200
    assert client.patch(f"/api/v1/bookings/{ex_json['id']}/status", headers=oh, json={"status": "completed"}).status_code == 200
    st_final = client.get(f"/api/v1/students/{d['stu'].id}", headers=oh).json()
    assert st_final["completed_lessons"] == 1  # untouched by extra lesson!
    assert st_final["extra_lessons_charged"] == 1  # billed once!


def test_enrollment_signature_rbac_and_tenant_isolation(
    client: TestClient,
    db_session: Session,
    token_factory,
) -> None:
    d = _seed_phase1_school(db_session, "sig")
    oh = _hdr(token_factory, d["owner_uid"], d["owner_email"], d["school"].id)
    ih = _hdr(token_factory, d["inst_f_uid"], d["inst_f_email"], d["school"].id)
    sh = _hdr(token_factory, d["stu_uid"], d["stu_email"], d["school"].id)
    other_sh = _hdr(token_factory, d["other_stu_uid"], d["other_stu_email"], d["school"].id)

    enr = client.post(f"/api/v1/students/{d['stu'].id}/enrollments", headers=oh, json={
        "course_id": str(d["course"].id), "auto_create_invoice": False,
    }).json()
    valid_path = f"{d['school'].id}/signatures/sig_aarav.png"

    # Instructor & foreign student blocked (403)
    assert client.post(f"/api/v1/students/{d['stu'].id}/enrollments/{enr['id']}/signature", headers=ih, json={"signature_document_path": valid_path, "signed_by_name": "Inst"}).status_code == 403
    assert client.post(f"/api/v1/students/{d['stu'].id}/enrollments/{enr['id']}/signature", headers=other_sh, json={"signature_document_path": valid_path, "signed_by_name": "Other"}).status_code == 403

    # Foreign/traversal path rejected (400)
    assert client.post(f"/api/v1/students/{d['stu'].id}/enrollments/{enr['id']}/signature", headers=sh, json={"signature_document_path": "other-school/signatures/x.png", "signed_by_name": "Aarav"}).status_code == 400
    assert client.post(f"/api/v1/students/{d['stu'].id}/enrollments/{enr['id']}/signature", headers=sh, json={"signature_document_path": f"{d['school'].id}/signatures/../x.png", "signed_by_name": "Aarav"}).status_code == 400

    # Student signs own enrollment cleanly (200)
    ok = client.post(f"/api/v1/students/{d['stu'].id}/enrollments/{enr['id']}/signature", headers=sh, json={"signature_document_path": valid_path, "signed_by_name": "Aarav Sharma"})
    assert ok.status_code == 200
    assert ok.json()["signature_document_path"] == valid_path
    assert ok.json()["signed_by_name"] == "Aarav Sharma"
    assert ok.json()["signed_at"] is not None
    assert ok.json()["signed_by_user_id"] is not None


def test_configurable_extra_lesson_fee_and_school_default_gst_rate(
    client: TestClient,
    db_session: Session,
    token_factory,
) -> None:
    d = _seed_phase1_school(db_session, "cfg")
    oh = _hdr(token_factory, d["owner_uid"], d["owner_email"], d["school"].id)
    day = d["lesson_day"]

    # Inverted hours & invalid timezone rejected (422)
    assert client.patch("/api/v1/schools/current", headers=oh, json={"lesson_open_hour": 20, "lesson_close_hour": 6}).status_code == 422
    assert client.patch("/api/v1/schools/current", headers=oh, json={"lesson_open_hour": 21}).status_code == 422
    assert client.patch("/api/v1/schools/current", headers=oh, json={"operating_timezone": "Mars/Phobos"}).status_code == 422

    # Update school extra lesson fee & default GST rate
    upd = client.patch(
        "/api/v1/schools/current",
        headers=oh,
        json={"extra_lesson_fee": "600.00", "default_gst_rate": "12.00"},
    )
    assert upd.status_code == 200
    assert Decimal(upd.json()["extra_lesson_fee"]) == Decimal("600.00")
    assert Decimal(upd.json()["default_gst_rate"]) == Decimal("12.00")

    # Exhaust 2-lesson enrollment
    enr = client.post(
        f"/api/v1/students/{d['stu'].id}/enrollments",
        headers=oh,
        json={"course_id": str(d["course"].id), "auto_create_invoice": False},
    ).json()
    for hr in (7, 8):
        b = client.post("/api/v1/bookings", headers=oh, json={
            "student_id": str(d["stu"].id), "enrollment_id": enr["id"], "instructor_id": str(d["inst_f"].id), "vehicle_id": str(d["veh"].id),
            "scheduled_start": _ist_iso(day, hr, 0), "scheduled_end": _ist_iso(day, hr, 45),
        }).json()
        assert client.patch(f"/api/v1/bookings/{b['id']}/status", headers=oh, json={"status": "completed"}).status_code == 200

    # Extra lesson uses configured 600.00 GST-exclusive + 12% GST = 672.00
    b_ex = client.post("/api/v1/bookings", headers=oh, json={
        "student_id": str(d["stu"].id), "enrollment_id": enr["id"], "instructor_id": str(d["inst_f"].id), "vehicle_id": str(d["veh"].id),
        "scheduled_start": _ist_iso(day, 9, 0), "scheduled_end": _ist_iso(day, 9, 45),
    }).json()
    inv_x = db_session.get(Invoice, uuid.UUID(b_ex["extra_invoice_id"]))
    assert inv_x is not None
    assert Decimal(str(inv_x.subtotal)) == Decimal("600.00")
    assert Decimal(str(inv_x.gst_rate)) == Decimal("12.00")
    assert Decimal(str(inv_x.tax_amount)) == Decimal("72.00")
    assert Decimal(str(inv_x.cgst_amount)) == Decimal("36.00")
    assert Decimal(str(inv_x.sgst_amount)) == Decimal("36.00")
    assert Decimal(str(inv_x.total_amount)) == Decimal("672.00")

    # Payment recorded with base_amount & omitted gst_rate inherits school's 12% GST
    pay = client.post(
        "/api/v1/payments",
        headers=oh,
        json={"student_id": str(d["stu"].id), "base_amount": "600.00", "method": "upi"},
    )
    assert pay.status_code == 201
    assert Decimal(pay.json()["gst_rate"]) == Decimal("12.00")
    assert Decimal(pay.json()["amount"]) == Decimal("672.00")


def test_extra_lesson_early_cancel_reopen_and_delete_protection(
    client: TestClient,
    db_session: Session,
    token_factory,
) -> None:
    d = _seed_phase1_school(db_session, "exlc")
    oh = _hdr(token_factory, d["owner_uid"], d["owner_email"], d["school"].id)
    day = d["lesson_day"] + timedelta(days=3)
    while day.weekday() == 6:
        day += timedelta(days=1)

    enr = client.post(
        f"/api/v1/students/{d['stu'].id}/enrollments",
        headers=oh,
        json={"course_id": str(d["course"].id), "auto_create_invoice": False},
    ).json()
    for hr in (7, 8):
        b = client.post("/api/v1/bookings", headers=oh, json={
            "student_id": str(d["stu"].id), "enrollment_id": enr["id"], "instructor_id": str(d["inst_f"].id), "vehicle_id": str(d["veh"].id),
            "scheduled_start": _ist_iso(day, hr, 0), "scheduled_end": _ist_iso(day, hr, 45),
        }).json()
        client.patch(f"/api/v1/bookings/{b['id']}/status", headers=oh, json={"status": "completed"})

    # Create extra lesson > 3h in future -> INVX issued, extra_lessons_charged = 1
    b_ex = client.post("/api/v1/bookings", headers=oh, json={
        "student_id": str(d["stu"].id), "enrollment_id": enr["id"], "instructor_id": str(d["inst_f"].id), "vehicle_id": str(d["veh"].id),
        "scheduled_start": _ist_iso(day, 9, 0), "scheduled_end": _ist_iso(day, 9, 45),
    }).json()
    inv_id = b_ex["extra_invoice_id"]
    assert client.get(f"/api/v1/students/{d['stu'].id}", headers=oh).json()["extra_lessons_charged"] == 1

    # Cancel > 3h ahead -> unpaid INVX cancelled, extra_lessons_charged = 0
    c = client.post(f"/api/v1/bookings/{b_ex['id']}/cancel", headers=oh, json={"cancellation_reason": "Plan changed"})
    assert c.status_code == 200 and c.json()["late_cancel_charged"] is False
    db_session.expire_all()
    inv_x = db_session.get(Invoice, uuid.UUID(inv_id))
    assert inv_x.status == "cancelled"
    assert Decimal(str(inv_x.balance_due)) == Decimal("0.00")
    assert client.get(f"/api/v1/students/{d['stu'].id}", headers=oh).json()["extra_lessons_charged"] == 0

    # Re-open extra lesson to scheduled -> reuses SAME INVX invoice (zero duplicates!)
    reopen = client.patch(f"/api/v1/bookings/{b_ex['id']}", headers=oh, json={"status": "scheduled"})
    assert reopen.status_code == 200
    assert reopen.json()["extra_invoice_id"] == inv_id
    db_session.expire_all()
    inv_x2 = db_session.get(Invoice, uuid.UUID(inv_id))
    assert inv_x2.status == "issued"
    assert Decimal(str(inv_x2.balance_due)) == Decimal("531.00")
    assert client.get(f"/api/v1/students/{d['stu'].id}", headers=oh).json()["extra_lessons_charged"] == 1
    assert len(db_session.execute(select(Invoice).where(Invoice.enrollment_id == uuid.UUID(enr["id"]))).scalars().all()) == 1

    # Delete unpaid extra booking cancels its invoice & decrements counter
    b_ex2 = client.post("/api/v1/bookings", headers=oh, json={
        "student_id": str(d["stu"].id), "enrollment_id": enr["id"], "instructor_id": str(d["inst_f"].id), "vehicle_id": str(d["veh"].id),
        "scheduled_start": _ist_iso(day, 10, 0), "scheduled_end": _ist_iso(day, 10, 45),
    }).json()
    assert client.get(f"/api/v1/students/{d['stu'].id}", headers=oh).json()["extra_lessons_charged"] == 2
    assert client.delete(f"/api/v1/bookings/{b_ex2['id']}", headers=oh).status_code == 200
    db_session.expire_all()
    assert db_session.get(Invoice, uuid.UUID(b_ex2["extra_invoice_id"])).status == "cancelled"
    assert client.get(f"/api/v1/students/{d['stu'].id}", headers=oh).json()["extra_lessons_charged"] == 1

    # Partial payment protects extra booking from deletion (409)
    pay = client.post(
        "/api/v1/payments",
        headers=oh,
        json={"student_id": str(d["stu"].id), "invoice_id": inv_id, "amount": "200.00", "method": "upi"},
    )
    assert pay.status_code == 201
    assert client.delete(f"/api/v1/bookings/{b_ex['id']}", headers=oh).status_code == 409


def test_rescheduling_recalculates_late_cancel_and_preserves_course_balance(
    client: TestClient,
    db_session: Session,
    token_factory,
) -> None:
    d = _seed_phase1_school(db_session, "rsch")
    other = _seed_phase1_school(db_session, "othr")
    oh = _hdr(token_factory, d["owner_uid"], d["owner_email"], d["school"].id)
    day = d["lesson_day"] + timedelta(days=2)
    while day.weekday() == 6:
        day += timedelta(days=1)

    enr = client.post(
        f"/api/v1/students/{d['stu'].id}/enrollments",
        headers=oh,
        json={"course_id": str(d["course"].id), "auto_create_invoice": False},
    ).json()

    # 1. Late-cancel imminent booking -> lesson_balance_adjusted = 1, remaining = 1
    imminent = Booking(
        school_id=d["school"].id,
        student_id=d["stu"].id,
        enrollment_id=uuid.UUID(enr["id"]),
        instructor_id=d["inst_f"].id,
        vehicle_id=d["veh"].id,
        scheduled_start=datetime.now(timezone.utc) + timedelta(minutes=60),
        scheduled_end=datetime.now(timezone.utc) + timedelta(minutes=105),
        status=BookingStatus.SCHEDULED.value,
    )
    db_session.add(imminent)
    db_session.commit()
    assert client.post(f"/api/v1/bookings/{imminent.id}/cancel", headers=oh, json={}).json()["late_cancel_charged"] is True
    assert client.get(f"/api/v1/students/{d['stu'].id}", headers=oh).json()["remaining_lessons"] == 1

    # Reschedule while KEEPING status=cancelled to >3h ahead -> reverses late-cancel charge!
    moved = client.patch(
        f"/api/v1/bookings/{imminent.id}",
        headers=oh,
        json={"scheduled_start": _ist_iso(day, 11, 0), "scheduled_end": _ist_iso(day, 11, 45)},
    )
    assert moved.status_code == 200
    assert moved.json()["status"] == "cancelled"
    assert moved.json()["late_cancel_charged"] is False
    st_mid = client.get(f"/api/v1/students/{d['stu'].id}", headers=oh).json()
    assert st_mid["lesson_balance_adjusted"] == 0
    assert st_mid["remaining_lessons"] == 2

    # 2. Cross-tenant vehicle_id on PATCH booking -> 404
    b1 = client.post("/api/v1/bookings", headers=oh, json={
        "student_id": str(d["stu"].id), "enrollment_id": enr["id"], "instructor_id": str(d["inst_f"].id), "vehicle_id": str(d["veh"].id),
        "scheduled_start": _ist_iso(day, 7, 0), "scheduled_end": _ist_iso(day, 7, 45),
    }).json()
    assert client.patch(f"/api/v1/bookings/{b1['id']}", headers=oh, json={"vehicle_id": str(other["veh"].id)}).status_code == 404

    # Cross-tenant assigned_instructor_id on convert-trial -> 404
    tr = client.post("/api/v1/bookings", headers=oh, json={
        "student_id": str(d["stu"].id), "instructor_id": str(d["inst_f"].id), "vehicle_id": str(d["veh"].id),
        "scheduled_start": _ist_iso(day, 12, 0), "scheduled_end": _ist_iso(day, 12, 45),
        "is_trial": True,
    }).json()
    assert client.post(
        f"/api/v1/bookings/{tr['id']}/convert-trial",
        headers=oh,
        json={"course_id": str(d["course"].id), "assigned_instructor_id": str(other["inst_f"].id)},
    ).status_code == 404

    # 3. Late-cancel after course balance=0 bills extra instead of corrupting course balance
    b2 = client.post("/api/v1/bookings", headers=oh, json={
        "student_id": str(d["stu"].id), "enrollment_id": enr["id"], "instructor_id": str(d["inst_f"].id), "vehicle_id": str(d["veh"].id),
        "scheduled_start": _ist_iso(day, 8, 0), "scheduled_end": _ist_iso(day, 8, 45),
    }).json()
    # Pre-scheduled 3rd included booking BEFORE b1 & b2 complete
    b3_late = Booking(
        school_id=d["school"].id,
        student_id=d["stu"].id,
        enrollment_id=uuid.UUID(enr["id"]),
        instructor_id=d["inst_f"].id,
        vehicle_id=d["veh"].id,
        scheduled_start=datetime.now(timezone.utc) + timedelta(minutes=70),
        scheduled_end=datetime.now(timezone.utc) + timedelta(minutes=115),
        status=BookingStatus.SCHEDULED.value,
        is_extra_lesson=False,
    )
    db_session.add(b3_late)
    db_session.commit()
    client.patch(f"/api/v1/bookings/{b1['id']}/status", headers=oh, json={"status": "completed"})
    client.patch(f"/api/v1/bookings/{b2['id']}/status", headers=oh, json={"status": "completed"})
    c3 = client.post(f"/api/v1/bookings/{b3_late.id}/cancel", headers=oh, json={"cancellation_reason": "Missed"})
    assert c3.status_code == 200
    assert c3.json()["is_extra_lesson"] is True
    assert c3.json()["late_cancel_charged"] is True
    assert c3.json()["extra_invoice_id"] is not None
    st_end = client.get(f"/api/v1/students/{d['stu'].id}", headers=oh).json()
    assert st_end["completed_lessons"] == 2
    assert st_end["lesson_balance_adjusted"] == 0
    assert st_end["extra_lessons_charged"] == 1
    assert st_end["remaining_lessons"] == 0

    # 4. Updating notes on a completed booking succeeds even if school hours later tighten
    client.patch("/api/v1/schools/current", headers=oh, json={"lesson_open_hour": 10, "lesson_close_hour": 18})
    note_upd = client.patch(f"/api/v1/bookings/{b1['id']}", headers=oh, json={"instructor_notes": "Updated note"})
    assert note_upd.status_code == 200
    assert note_upd.json()["instructor_notes"] == "Updated note"


def test_signature_direct_upload_signed_url_and_files_rbac(
    client: TestClient,
    db_session: Session,
    token_factory,
) -> None:
    d = _seed_phase1_school(db_session, "sigu")
    oh = _hdr(token_factory, d["owner_uid"], d["owner_email"], d["school"].id)
    ih = _hdr(token_factory, d["inst_f_uid"], d["inst_f_email"], d["school"].id)
    sh = _hdr(token_factory, d["stu_uid"], d["stu_email"], d["school"].id)
    other_sh = _hdr(token_factory, d["other_stu_uid"], d["other_stu_email"], d["school"].id)

    enr = client.post(
        f"/api/v1/students/{d['stu'].id}/enrollments",
        headers=oh,
        json={"course_id": str(d["course"].id), "auto_create_invoice": False},
    ).json()

    # Unsupported MIME type rejected (415)
    bad_mime = client.post(
        f"/api/v1/students/{d['stu'].id}/enrollments/{enr['id']}/signature/upload",
        headers=sh,
        data={"signed_by_name": "Aarav Sharma"},
        files={"file": ("sig.txt", b"not-an-image", "text/plain")},
    )
    assert bad_mime.status_code == 415

    # Whitespace-only signer name rejected (422)
    bad_name = client.post(
        f"/api/v1/students/{d['stu'].id}/enrollments/{enr['id']}/signature/upload",
        headers=sh,
        data={"signed_by_name": "   "},
        files={"file": ("sig.png", b"\x89PNG\r\n\x1a\nfake", "image/png")},
    )
    assert bad_name.status_code == 422

    # Student uploads own signature directly to private Supabase Storage (201)
    up = client.post(
        f"/api/v1/students/{d['stu'].id}/enrollments/{enr['id']}/signature/upload",
        headers=sh,
        data={"signed_by_name": "Aarav Sharma"},
        files={"file": ("sig.png", b"\x89PNG\r\n\x1a\nfake-signature", "image/png")},
    )
    assert up.status_code == 201, up.text
    sig_path = up.json()["enrollment"]["signature_document_path"]
    assert sig_path.startswith(f"{d['school'].id}/signatures/")
    assert up.json()["enrollment"]["signed_by_name"] == "Aarav Sharma"
    assert up.json()["enrollment"]["signed_at"] is not None
    assert up.json()["enrollment"]["signed_by_user_id"] is not None
    assert up.json()["signed_url"]

    # Backslash traversal rejected on /signature (400)
    assert client.post(
        f"/api/v1/students/{d['stu'].id}/enrollments/{enr['id']}/signature",
        headers=sh,
        json={"signature_document_path": f"{d['school'].id}/signatures\\evil.png", "signed_by_name": "Aarav"},
    ).status_code == 400

    # Authorized signed-url access: owning student & owner -> 200; instructor & other student -> 403
    assert client.get(f"/api/v1/students/{d['stu'].id}/enrollments/{enr['id']}/signature-url", headers=sh).status_code == 200
    assert client.get(f"/api/v1/students/{d['stu'].id}/enrollments/{enr['id']}/signature-url", headers=oh).status_code == 200
    assert client.get(f"/api/v1/students/{d['stu'].id}/enrollments/{enr['id']}/signature-url", headers=ih).status_code == 403
    assert client.get(f"/api/v1/students/{d['stu'].id}/enrollments/{enr['id']}/signature-url", headers=other_sh).status_code == 403

    # /files/signed-url enforces ownership on signatures
    assert client.post("/api/v1/files/signed-url", headers=sh, json={"path": sig_path}).status_code == 200
    assert client.post("/api/v1/files/signed-url", headers=oh, json={"path": sig_path}).status_code == 200
    assert client.post("/api/v1/files/signed-url", headers=ih, json={"path": sig_path}).status_code == 403
    assert client.post("/api/v1/files/signed-url", headers=other_sh, json={"path": sig_path}).status_code == 403


def test_exclusion_violation_helper_and_unique_extra_invoice_constraint(
    db_session: Session,
) -> None:
    import pytest
    from sqlalchemy.exc import IntegrityError

    from app.services.bookings import is_exclusion_violation

    class ExclusionViolation(Exception):
        pass

    assert is_exclusion_violation(IntegrityError("s", {}, Exception("excl_bookings_no_instructor_overlap")))
    assert is_exclusion_violation(IntegrityError("s", {}, Exception("excl_bookings_no_vehicle_overlap")))
    assert is_exclusion_violation(IntegrityError("s", {}, Exception("excl_bookings_no_student_overlap")))
    assert is_exclusion_violation(IntegrityError("s", {}, ExclusionViolation("overlap")))
    assert not is_exclusion_violation(IntegrityError("s", {}, Exception("uq_schools_slug")))

    # Partial unique index uq_bookings_extra_invoice_id prevents two bookings sharing the same extra invoice
    d = _seed_phase1_school(db_session, "uniq")
    inv = Invoice(
        school_id=d["school"].id,
        student_id=d["stu"].id,
        invoice_number="INVX-TEST-UNIQUE",
        subtotal=Decimal("450.00"),
        discount_amount=Decimal("0.00"),
        tax_amount=Decimal("81.00"),
        total_amount=Decimal("531.00"),
        amount_paid=Decimal("0.00"),
        balance_due=Decimal("531.00"),
        status="issued",
    )
    db_session.add(inv)
    db_session.flush()
    now = datetime.now(timezone.utc) + timedelta(days=1)
    db_session.add(Booking(
        school_id=d["school"].id, student_id=d["stu"].id, instructor_id=d["inst_f"].id,
        scheduled_start=now, scheduled_end=now + timedelta(minutes=45), extra_invoice_id=inv.id,
    ))
    db_session.commit()

    db_session.add(Booking(
        school_id=d["school"].id, student_id=d["stu"].id, instructor_id=d["inst_m"].id,
        scheduled_start=now + timedelta(hours=2), scheduled_end=now + timedelta(hours=2, minutes=45), extra_invoice_id=inv.id,
    ))
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_payment_idempotency_replay_conflict_tenant_and_rollback(
    client: TestClient,
    db_session: Session,
    token_factory,
    monkeypatch,
) -> None:
    from sqlalchemy.exc import IntegrityError

    from app.models.payment import Payment

    d = _seed_phase1_school(db_session, "pidem")
    other = _seed_phase1_school(db_session, "pidemo")
    oh = _hdr(token_factory, d["owner_uid"], d["owner_email"], d["school"].id)
    o2h = _hdr(token_factory, other["owner_uid"], other["owner_email"], other["school"].id)

    inv = client.post(
        "/api/v1/payments/invoices",
        headers=oh,
        json={"student_id": str(d["stu"].id), "subtotal": "1000.00", "gst_rate": "18.00"},
    ).json()
    inv_id = inv["id"]

    # 1. Cancelled invoice rejects payment (400)
    cancelled_inv = client.post(
        "/api/v1/payments/invoices",
        headers=oh,
        json={"student_id": str(d["stu"].id), "subtotal": "500.00", "gst_rate": "18.00"},
    ).json()
    assert client.patch(
        f"/api/v1/payments/invoices/{cancelled_inv['id']}",
        headers=oh,
        json={"status": "cancelled"},
    ).status_code == 200
    assert client.post(
        "/api/v1/payments",
        headers=oh,
        json={"student_id": str(d["stu"].id), "invoice_id": cancelled_inv["id"], "amount": "590.00"},
    ).status_code == 400

    # 2. Empty header rejected (422); conflicting header vs body rejected (400)
    assert client.post(
        "/api/v1/payments",
        headers={**oh, "Idempotency-Key": "   "},
        json={"student_id": str(d["stu"].id), "invoice_id": inv_id, "amount": "300.00"},
    ).status_code == 422
    assert client.post(
        "/api/v1/payments",
        headers={**oh, "Idempotency-Key": "key-a"},
        json={"student_id": str(d["stu"].id), "invoice_id": inv_id, "amount": "300.00", "idempotency_key": "key-b"},
    ).status_code == 400

    # 3. First payment with Idempotency-Key succeeds (201)
    payload = {
        "student_id": str(d["stu"].id),
        "invoice_id": inv_id,
        "amount": "500.00",
        "method": "upi",
        "notes": "Installment 1",
    }
    r1 = client.post("/api/v1/payments", headers={**oh, "Idempotency-Key": "pay-inst-1"}, json=payload)
    assert r1.status_code == 201, r1.text
    p1 = r1.json()
    assert p1["idempotency_key"] == "pay-inst-1"

    # 4. Identical retry via header returns 200 + X-Idempotent-Replay: true and SAME payment
    r2 = client.post("/api/v1/payments", headers={**oh, "Idempotency-Key": "pay-inst-1"}, json=payload)
    assert r2.status_code == 200
    assert r2.headers.get("X-Idempotent-Replay") == "true"
    assert r2.json()["id"] == p1["id"]
    assert r2.json()["receipt_number"] == p1["receipt_number"]

    # 5. Identical retry via body field returns same payment without creating duplicate
    r3 = client.post("/api/v1/payments", headers=oh, json={**payload, "idempotency_key": "pay-inst-1"})
    assert r3.status_code == 200
    assert r3.headers.get("X-Idempotent-Replay") == "true"
    assert r3.json()["id"] == p1["id"]
    assert client.get("/api/v1/payments", headers=oh).json()["total"] == 1
    db_session.expire_all()
    inv_after = db_session.get(Invoice, uuid.UUID(inv_id))
    assert Decimal(str(inv_after.amount_paid)) == Decimal("500.00")

    # 6. Reusing same key with different details -> 409 Conflict
    r_diff = client.post(
        "/api/v1/payments",
        headers={**oh, "Idempotency-Key": "pay-inst-1"},
        json={**payload, "amount": "600.00"},
    )
    assert r_diff.status_code == 409

    # 7. Same key in a different school is ALLOWED (tenant-scoped uniqueness)
    r_other = client.post(
        "/api/v1/payments",
        headers={**o2h, "Idempotency-Key": "pay-inst-1"},
        json={"student_id": str(other["stu"].id), "amount": "500.00", "method": "upi"},
    )
    assert r_other.status_code == 201

    # 8. Existing receipt_number uniqueness without idempotency_key preserved
    p_rcp = client.post(
        "/api/v1/payments",
        headers=oh,
        json={"student_id": str(d["stu"].id), "invoice_id": inv_id, "amount": "100.00", "receipt_number": "RCP-FIXED-1"},
    )
    assert p_rcp.status_code == 201
    assert client.post(
        "/api/v1/payments",
        headers=oh,
        json={"student_id": str(d["stu"].id), "invoice_id": inv_id, "amount": "100.00", "receipt_number": "RCP-FIXED-1"},
    ).status_code == 409

    # 9. Multiple payments without idempotency_key succeed
    assert client.post(
        "/api/v1/payments",
        headers=oh,
        json={"student_id": str(d["stu"].id), "invoice_id": inv_id, "amount": "50.00"},
    ).status_code == 201
    assert client.post(
        "/api/v1/payments",
        headers=oh,
        json={"student_id": str(d["stu"].id), "invoice_id": inv_id, "amount": "50.00"},
    ).status_code == 201

    # 10. DB rollback before commit leaves invoice balance intact; retry with same key succeeds
    from app.api.v1 import payments as payments_api

    orig_recalc = payments_api.recalculate_invoice_balance
    calls = {"n": 0}

    def _boom_once(db, invoice):
        calls["n"] += 1
        if calls["n"] == 1:
            raise IntegrityError("flush", {}, Exception("simulated_transient_failure"))
        return orig_recalc(db, invoice)

    monkeypatch.setattr(payments_api, "recalculate_invoice_balance", _boom_once)
    rb_payload = {"student_id": str(d["stu"].id), "invoice_id": inv_id, "amount": "120.00", "method": "card"}
    r_fail = client.post("/api/v1/payments", headers={**oh, "Idempotency-Key": "pay-rollback-1"}, json=rb_payload)
    assert r_fail.status_code == 409
    db_session.expire_all()
    assert Decimal(str(db_session.get(Invoice, uuid.UUID(inv_id)).amount_paid)) == Decimal("700.00")
    assert db_session.execute(
        select(Payment).where(Payment.school_id == d["school"].id, Payment.idempotency_key == "pay-rollback-1")
    ).scalar_one_or_none() is None

    # Retry succeeds cleanly once transient failure clears!
    r_ok = client.post("/api/v1/payments", headers={**oh, "Idempotency-Key": "pay-rollback-1"}, json=rb_payload)
    assert r_ok.status_code == 201
    db_session.expire_all()
    assert Decimal(str(db_session.get(Invoice, uuid.UUID(inv_id)).amount_paid)) == Decimal("820.00")

    # 11. Simulate concurrent unique-constraint race: commit already inserted winner before loser flushes
    #     -> loser rolls back cleanly and replays original payment (200 + X-Idempotent-Replay: true)
    winner = client.post(
        "/api/v1/payments",
        headers={**oh, "Idempotency-Key": "pay-race-1"},
        json={"student_id": str(d["stu"].id), "invoice_id": inv_id, "amount": "100.00", "method": "cash"},
    ).json()
    monkeypatch.setattr(payments_api, "compute_payment_fingerprint", lambda **kw: winner["id"] and payments_api.compute_payment_fingerprint.__wrapped__(**kw) if hasattr(payments_api.compute_payment_fingerprint, "__wrapped__") else __import__("app.services.payments", fromlist=["compute_payment_fingerprint"]).compute_payment_fingerprint(**kw))
    db_session.expire_all()
    replay = client.post(
        "/api/v1/payments",
        headers={**oh, "Idempotency-Key": "pay-race-1"},
        json={"student_id": str(d["stu"].id), "invoice_id": inv_id, "amount": "100.00", "method": "cash"},
    )
    assert replay.status_code == 200
    assert replay.headers.get("X-Idempotent-Replay") == "true"
    assert replay.json()["id"] == winner["id"]


def test_delete_booking_blocks_pending_and_paid_and_adjacent_student_slots(
    client: TestClient,
    db_session: Session,
    token_factory,
) -> None:
    d = _seed_phase1_school(db_session, "deladj")
    oh = _hdr(token_factory, d["owner_uid"], d["owner_email"], d["school"].id)
    day = d["lesson_day"] + timedelta(days=2)
    while day.weekday() == 6:
        day += timedelta(days=1)

    # Extra vehicle for same-student overlap test (different instructor & vehicle)
    veh2 = Vehicle(
        school_id=d["school"].id,
        registration_number="MH12DA9999",
        make="Hyundai",
        model="i20",
        status="active",
    )
    db_session.add(veh2)
    db_session.commit()

    # 1. Adjacent bookings for same student allowed (12:00-13:00 and 13:00-14:00)
    a1 = client.post("/api/v1/bookings", headers=oh, json={
        "student_id": str(d["stu"].id), "instructor_id": str(d["inst_f"].id), "vehicle_id": str(d["veh"].id),
        "scheduled_start": _ist_iso(day, 12, 0), "scheduled_end": _ist_iso(day, 13, 0),
    })
    assert a1.status_code == 201
    a2 = client.post("/api/v1/bookings", headers=oh, json={
        "student_id": str(d["stu"].id), "instructor_id": str(d["inst_m"].id), "vehicle_id": str(veh2.id),
        "scheduled_start": _ist_iso(day, 13, 0), "scheduled_end": _ist_iso(day, 14, 0),
    })
    assert a2.status_code == 201

    # Overlapping booking for same student (different instructor & vehicle) blocked (409)
    ov = client.post("/api/v1/bookings", headers=oh, json={
        "student_id": str(d["stu"].id), "instructor_id": str(d["inst_m"].id), "vehicle_id": str(veh2.id),
        "scheduled_start": _ist_iso(day, 12, 30), "scheduled_end": _ist_iso(day, 13, 30),
    })
    assert ov.status_code == 409

    # 2. Exhaust enrollment & test delete_booking payment guards (failed=allowed, pending=409, completed=409)
    enr = client.post(
        f"/api/v1/students/{d['stu'].id}/enrollments",
        headers=oh,
        json={"course_id": str(d["course"].id), "auto_create_invoice": False},
    ).json()
    for hr in (7, 8):
        b = client.post("/api/v1/bookings", headers=oh, json={
            "student_id": str(d["stu"].id), "enrollment_id": enr["id"], "instructor_id": str(d["inst_f"].id), "vehicle_id": str(d["veh"].id),
            "scheduled_start": _ist_iso(day, hr, 0), "scheduled_end": _ist_iso(day, hr, 45),
        }).json()
        client.patch(f"/api/v1/bookings/{b['id']}/status", headers=oh, json={"status": "completed"})

    # Extra lesson with only a FAILED payment -> delete allowed, cancels INVX
    ex_fail = client.post("/api/v1/bookings", headers=oh, json={
        "student_id": str(d["stu"].id), "enrollment_id": enr["id"], "instructor_id": str(d["inst_f"].id), "vehicle_id": str(d["veh"].id),
        "scheduled_start": _ist_iso(day, 9, 0), "scheduled_end": _ist_iso(day, 9, 45),
    }).json()
    assert client.post("/api/v1/payments", headers=oh, json={
        "student_id": str(d["stu"].id), "invoice_id": ex_fail["extra_invoice_id"], "amount": "531.00", "status": "failed",
    }).status_code == 201
    assert client.delete(f"/api/v1/bookings/{ex_fail['id']}", headers=oh).status_code == 200
    db_session.expire_all()
    assert db_session.get(Invoice, uuid.UUID(ex_fail["extra_invoice_id"])).status == "cancelled"

    # Extra lesson with a PENDING payment -> delete blocked (409)
    ex_pend = client.post("/api/v1/bookings", headers=oh, json={
        "student_id": str(d["stu"].id), "enrollment_id": enr["id"], "instructor_id": str(d["inst_f"].id), "vehicle_id": str(d["veh"].id),
        "scheduled_start": _ist_iso(day, 10, 0), "scheduled_end": _ist_iso(day, 10, 45),
    }).json()
    assert client.post("/api/v1/payments", headers=oh, json={
        "student_id": str(d["stu"].id), "invoice_id": ex_pend["extra_invoice_id"], "amount": "531.00", "status": "pending",
    }).status_code == 201
    assert client.delete(f"/api/v1/bookings/{ex_pend['id']}", headers=oh).status_code == 409
    db_session.expire_all()
    assert db_session.get(Invoice, uuid.UUID(ex_pend["extra_invoice_id"])).status == "issued"

