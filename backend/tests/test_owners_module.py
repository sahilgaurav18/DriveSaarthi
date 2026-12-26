"""Integration tests for `/api/v1/owners/*` auth, RBAC, IDOR isolation, and revenue math."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.base import BookingStatus, PaymentMethod, PaymentStatus, UserRole
from app.models.booking import Booking
from app.models.course import Course
from app.models.instructor import Instructor
from app.models.owner import Owner
from app.models.payment import Invoice, Payment
from app.models.payment_adjustment import PaymentAdjustment
from app.models.school import School, SchoolMember
from app.models.student import Enrollment, Student
from app.models.user import User


def _headers(token_factory, auth_uid: uuid.UUID, email: str, school_id: uuid.UUID | None = None) -> dict[str, str]:
    h = {"Authorization": f"Bearer {token_factory(auth_uid, email=email)}"}
    if school_id is not None:
        h["X-School-Id"] = str(school_id)
    return h


def _setup_school_tree(db: Session, slug: str, owner_email: str) -> dict:
    owner_uid = uuid.uuid4()
    owner_profile = Owner(
        user_id=owner_uid,
        full_name=f"Owner {slug}",
        email=owner_email,
        phone="9822000001",
        business_name=f"Biz {slug}",
        is_active=True,
    )
    owner_user = User(auth_user_id=owner_uid, email=owner_email, full_name=f"Owner {slug}", is_active=True)
    db.add_all([owner_profile, owner_user])
    db.flush()

    school = School(name=f"School {slug}", slug=slug, city="Pune", country="India", is_active=True, owner_id=owner_profile.id)
    db.add(school)
    db.flush()
    db.add(SchoolMember(school_id=school.id, user_id=owner_user.id, role=UserRole.SCHOOL_OWNER.value, is_active=True))

    course = Course(
        school_id=school.id,
        name=f"Car Course {slug}",
        code=f"CRS-{slug}",
        total_lessons=20,
        duration_days=30,
        lesson_duration_minutes=45,
        base_fee=Decimal("8000.00"),
    )
    inst_uid = uuid.uuid4()
    inst_user = User(auth_user_id=inst_uid, email=f"inst.{slug}@example.com", full_name=f"Inst {slug}", is_active=True)
    stu_uid = uuid.uuid4()
    stu_user = User(auth_user_id=stu_uid, email=f"stu.{slug}@example.com", full_name=f"Stu {slug}", is_active=True)
    db.add_all([course, inst_user, stu_user])
    db.flush()

    db.add(SchoolMember(school_id=school.id, user_id=inst_user.id, role=UserRole.INSTRUCTOR.value, is_active=True))
    db.add(SchoolMember(school_id=school.id, user_id=stu_user.id, role=UserRole.STUDENT.value, is_active=True))

    inst = Instructor(
        school_id=school.id,
        user_id=inst_user.id,
        employee_code=f"EMP-{slug}",
        full_name=f"Instructor {slug}",
        email=inst_user.email,
        phone="9822000010",
        licence_number=f"LIC-{slug}",
        specializations=[course.name],
    )
    stu = Student(
        school_id=school.id,
        user_id=stu_user.id,
        admission_number=f"ADM-{slug}",
        full_name=f"Student {slug}",
        email=stu_user.email,
        phone="9822000020",
    )
    db.add_all([inst, stu])
    db.flush()

    enr = Enrollment(
        school_id=school.id,
        student_id=stu.id,
        course_id=course.id,
        assigned_instructor_id=inst.id,
        agreed_fee=Decimal("8000.00"),
    )
    db.add(enr)
    db.flush()

    now = datetime.now(timezone.utc)
    # Booking with NO payment (must NOT count as revenue!)
    bkg = Booking(
        school_id=school.id,
        student_id=stu.id,
        enrollment_id=enr.id,
        instructor_id=inst.id,
        scheduled_start=now + timedelta(days=2),
        scheduled_end=now + timedelta(days=2, hours=1),
        status=BookingStatus.SCHEDULED.value,
    )
    inv = Invoice(
        school_id=school.id,
        student_id=stu.id,
        enrollment_id=enr.id,
        invoice_number=f"INV-{slug}",
        subtotal=Decimal("8000.00"),
        discount_amount=Decimal("0.00"),
        tax_amount=Decimal("0.00"),
        total_amount=Decimal("8000.00"),
        amount_paid=Decimal("1000.00"),
        balance_due=Decimal("7000.00"),
        status="partially_paid",
    )
    db.add_all([bkg, inv])
    db.flush()

    # Completed payment: 1000.00 with 200.00 refund adjustment -> net 800.00
    p_ok = Payment(
        school_id=school.id,
        student_id=stu.id,
        invoice_id=inv.id,
        receipt_number=f"RCP-OK-{slug}",
        amount=Decimal("1000.00"),
        method=PaymentMethod.UPI.value,
        status=PaymentStatus.COMPLETED.value,
        paid_at=now,
    )
    # Pending payment: 500.00 (MUST be excluded from revenue)
    p_pend = Payment(
        school_id=school.id,
        student_id=stu.id,
        invoice_id=inv.id,
        receipt_number=f"RCP-PEND-{slug}",
        amount=Decimal("500.00"),
        method=PaymentMethod.CARD.value,
        status=PaymentStatus.PENDING.value,
        paid_at=now,
    )
    # Failed payment: 300.00 (MUST be excluded from revenue)
    p_fail = Payment(
        school_id=school.id,
        student_id=stu.id,
        invoice_id=inv.id,
        receipt_number=f"RCP-FAIL-{slug}",
        amount=Decimal("300.00"),
        method=PaymentMethod.CASH.value,
        status=PaymentStatus.FAILED.value,
        paid_at=now,
    )
    # Refunded payment: 400.00 (no adjustment row -> counts once as refunded 400.00)
    p_ref = Payment(
        school_id=school.id,
        student_id=stu.id,
        invoice_id=inv.id,
        receipt_number=f"RCP-REF-{slug}",
        amount=Decimal("400.00"),
        method=PaymentMethod.ONLINE.value,
        status=PaymentStatus.REFUNDED.value,
        paid_at=now,
    )
    db.add_all([p_ok, p_pend, p_fail, p_ref])
    db.flush()

    db.add(
        PaymentAdjustment(
            school_id=school.id,
            payment_id=p_ok.id,
            adjustment_type="refund",
            amount=Decimal("200.00"),
            reason="Partial fee refund",
            created_by_id=owner_user.id,
        )
    )
    db.commit()

    return {
        "owner_uid": owner_uid,
        "owner_email": owner_email,
        "owner_profile": owner_profile,
        "school": school,
        "inst": inst,
        "inst_uid": inst_uid,
        "inst_email": inst_user.email,
        "stu": stu,
        "stu_uid": stu_uid,
        "stu_email": stu_user.email,
        "course": course,
    }


def test_owners_module_auth_rbac_isolation_and_revenue_math(
    client: TestClient,
    db_session: Session,
    token_factory,
) -> None:
    a = _setup_school_tree(db_session, "alpha", "owner.alpha@example.com")
    b = _setup_school_tree(db_session, "beta", "owner.beta@example.com")

    # 1. Invalid/missing JWT rejected with 401
    assert client.get("/api/v1/owners/me").status_code == 401
    assert client.get("/api/v1/owners/me", headers={"Authorization": "Bearer not-a-jwt"}).status_code == 401

    # 2. Instructor & Student rejected with 403 from Owner-only APIs
    inst_h = _headers(token_factory, a["inst_uid"], a["inst_email"], a["school"].id)
    stu_h = _headers(token_factory, a["stu_uid"], a["stu_email"], a["school"].id)
    for ep in ("/api/v1/owners/me", "/api/v1/owners/dashboard", "/api/v1/owners/instructors", "/api/v1/owners/students", "/api/v1/owners/revenue/summary"):
        assert client.get(ep, headers=inst_h).status_code == 403
        assert client.get(ep, headers=stu_h).status_code == 403

    # 3. Valid Owner A can retrieve and update own profile (cannot alter role/is_active)
    own_a_h = _headers(token_factory, a["owner_uid"], a["owner_email"], a["school"].id)
    me = client.get("/api/v1/owners/me", headers=own_a_h)
    assert me.status_code == 200
    assert me.json()["email"] == a["owner_email"]
    assert len(me.json()["schools"]) == 1

    patched = client.patch(
        "/api/v1/owners/me",
        headers=own_a_h,
        json={"full_name": "Updated Alpha Owner", "role": "super_admin", "is_active": False},
    )
    assert patched.status_code == 200
    assert patched.json()["full_name"] == "Updated Alpha Owner"
    assert patched.json()["is_active"] is True
    assert patched.json()["role"] == "school_owner"

    # 4. Owner A sees ONLY own instructors & students (IDOR blocked for School B!)
    insts = client.get("/api/v1/owners/instructors", headers=own_a_h)
    assert insts.status_code == 200
    assert insts.json()["total"] == 1
    assert insts.json()["items"][0]["id"] == str(a["inst"].id)
    assert client.get(f"/api/v1/owners/instructors/{b['inst'].id}", headers=own_a_h).status_code == 404

    stus = client.get("/api/v1/owners/students", headers=own_a_h)
    assert stus.status_code == 200
    assert stus.json()["total"] == 1
    assert stus.json()["items"][0]["id"] == str(a["stu"].id)
    assert client.get(f"/api/v1/owners/students/{b['stu'].id}", headers=own_a_h).status_code == 404

    # 5. Cross-school X-School-Id rejected with 403
    wrong_school_h = _headers(token_factory, a["owner_uid"], a["owner_email"], b["school"].id)
    assert client.get("/api/v1/owners/dashboard", headers=wrong_school_h).status_code == 403
    assert client.get("/api/v1/owners/revenue/summary", headers=wrong_school_h).status_code == 403

    # 6. Exact revenue rules:
    # completed = 1000.00 (excluded pending 500, failed 300, unpaid booking!)
    # refunds = 200.00 (adjustment on p_ok) + 400.00 (p_ref status=refunded) = 600.00
    # net_revenue = 1000.00 - 600.00 = 400.00
    rev = client.get("/api/v1/owners/revenue/summary", headers=own_a_h)
    assert rev.status_code == 200
    rj = rev.json()
    assert Decimal(rj["total_revenue"]) == Decimal("1000.00")
    assert Decimal(rj["total_successful_payments"]["amount"]) == Decimal("1000.00")
    assert rj["total_successful_payments"]["count"] == 1
    assert Decimal(rj["pending_payments"]["amount"]) == Decimal("500.00")
    assert Decimal(rj["failed_payments"]["amount"]) == Decimal("300.00")
    assert Decimal(rj["refunded_payments"]["amount"]) == Decimal("600.00")
    assert Decimal(rj["net_revenue"]) == Decimal("400.00")
    assert Decimal(rj["by_method"]["upi"]) == Decimal("1000.00")

    daily = client.get("/api/v1/owners/revenue/daily", headers=own_a_h)
    assert daily.status_code == 200
    assert len(daily.json()) == 1
    assert Decimal(daily.json()[0]["net_revenue"]) == Decimal("400.00")

    monthly = client.get("/api/v1/owners/revenue/monthly", headers=own_a_h)
    assert monthly.status_code == 200
    assert len(monthly.json()) == 1

    txs = client.get("/api/v1/owners/revenue/transactions", headers=own_a_h)
    assert txs.status_code == 200
    assert txs.json()["total"] == 4

    dash = client.get("/api/v1/owners/dashboard", headers=own_a_h)
    assert dash.status_code == 200
    dj = dash.json()
    assert dj["total_instructors"] == 1
    assert dj["total_students"] == 1
    assert dj["total_bookings"] == 1
    assert Decimal(dj["total_collected_revenue"]) == Decimal("1000.00")
    assert Decimal(dj["net_revenue"]) == Decimal("400.00")


def test_user_without_owner_profile_gets_403(
    client: TestClient,
    db_session: Session,
    token_factory,
) -> None:
    uid = uuid.uuid4()
    u = User(auth_user_id=uid, email="noowner@example.com", full_name="No Owner", is_active=True)
    db_session.add(u)
    db_session.commit()
    h = _headers(token_factory, uid, u.email)
    assert client.get("/api/v1/owners/me", headers=h).status_code == 403

