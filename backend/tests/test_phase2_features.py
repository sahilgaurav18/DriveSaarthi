"""Comprehensive tests for Phase 2: enquiries, conversion, expenses, maintenance,
authoritative Decimal GST calculations, immutable payment adjustments,
student single-use invitation activation, password reset recovery, and optimized dashboard."""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.base import UserRole
from app.models.school import School
from tests.conftest import create_user_and_membership


def _setup_school_owner(db_session: Session, token_factory, slug: str, email: str):
    school = School(name=f"School {slug}", slug=slug, city="Pune", country="India")
    db_session.add(school)
    db_session.commit()
    user, _ = create_user_and_membership(
        db_session,
        email=email,
        full_name="Owner",
        school=school,
        role=UserRole.SCHOOL_OWNER,
    )
    tok = token_factory(user.auth_user_id, email=email)
    headers = {"Authorization": f"Bearer {tok}", "X-School-Id": str(school.id)}
    return school, user, headers


def test_enquiry_crud_notes_and_duplicate_safe_conversion(
    client: TestClient,
    db_session: Session,
    token_factory,
) -> None:
    _, _, h = _setup_school_owner(db_session, token_factory, "enq-school", "own@enq.in")
    course = client.post(
        "/api/v1/courses",
        headers=h,
        json={"name": "Car Standard", "code": "CAR-STD", "base_fee": 8000, "total_lessons": 20},
    ).json()

    enq = client.post(
        "/api/v1/enquiries",
        headers=h,
        json={
            "full_name": "Riya Kulkarni",
            "phone": "9876543210",
            "email": "riya@example.com",
            "source": "Instagram",
            "interested_course_id": course["id"],
            "follow_up_date": date.today().isoformat(),
            "notes": "Interested in morning batch",
        },
    )
    assert enq.status_code == 201, enq.text
    enq_id = enq.json()["id"]
    assert len(enq.json()["follow_up_notes"]) == 1

    # Add follow-up note
    note = client.post(
        f"/api/v1/enquiries/{enq_id}/notes",
        headers=h,
        json={"note": "Called back, wants trial tomorrow"},
    )
    assert note.status_code == 201

    # Convert to student
    conv = client.post(
        f"/api/v1/enquiries/{enq_id}/convert",
        headers=h,
        json={"course_id": course["id"], "agreed_fee": 7500},
    )
    assert conv.status_code == 200, conv.text
    assert conv.json()["student_id"]
    assert conv.json()["enrollment_id"]
    assert conv.json()["enquiry"]["status"] == "converted"
    assert len(conv.json()["enquiry"]["follow_up_notes"]) >= 2  # history preserved!

    # Duplicate conversion prevented
    dup = client.post(f"/api/v1/enquiries/{enq_id}/convert", headers=h, json={})
    assert dup.status_code == 409

    # Archive enquiry preserves record
    arch = client.delete(f"/api/v1/enquiries/{enq_id}", headers=h)
    assert arch.status_code == 200
    listed_active = client.get("/api/v1/enquiries", headers=h).json()
    assert listed_active["total"] == 0
    listed_all = client.get("/api/v1/enquiries?include_archived=true", headers=h).json()
    assert listed_all["total"] == 1


def test_expenses_maintenance_financial_calc_and_payment_adjustments(
    client: TestClient,
    db_session: Session,
    token_factory,
) -> None:
    _, _, h = _setup_school_owner(db_session, token_factory, "fin-school", "own@fin.in")
    st = client.post(
        "/api/v1/students",
        headers=h,
        json={"full_name": "Arjun Mehta", "phone": "9811223344", "email": "arjun@example.com"},
    ).json()
    veh = client.post(
        "/api/v1/vehicles",
        headers=h,
        json={"registration_number": "MH12AB1234", "make": "Maruti", "model": "Swift"},
    ).json()

    # 1. Authoritative GST calculation (intra-state & inter-state)
    intra = client.post(
        "/api/v1/payments/calculate",
        headers=h,
        json={"base_fee": 10000, "discount_amount": 500, "gst_rate": 18, "govt_fee": 600, "is_interstate": False},
    ).json()
    assert Decimal(intra["taxable_amount"]) == Decimal("9500.00")
    assert Decimal(intra["cgst_amount"]) == Decimal("855.00")
    assert Decimal(intra["sgst_amount"]) == Decimal("855.00")
    assert Decimal(intra["igst_amount"]) == Decimal("0.00")
    assert Decimal(intra["total_payable"]) == Decimal("11810.00")

    inter = client.post(
        "/api/v1/payments/calculate",
        headers=h,
        json={"base_fee": 1000, "gst_rate": 18, "is_interstate": True},
    ).json()
    assert Decimal(inter["igst_amount"]) == Decimal("180.00")
    assert Decimal(inter["cgst_amount"]) == Decimal("0.00")

    # 2. Invoice + payment using backend-authoritative base_amount
    inv = client.post(
        "/api/v1/payments/invoices",
        headers=h,
        json={"student_id": st["id"], "subtotal": 10000, "discount_amount": 500, "gst_rate": 18, "govt_fee": 600},
    )
    assert inv.status_code == 201, inv.text
    inv_id = inv.json()["id"]
    assert Decimal(inv.json()["total_amount"]) == Decimal("11810.00")

    pay = client.post(
        "/api/v1/payments",
        headers=h,
        json={
            "student_id": st["id"],
            "invoice_id": inv_id,
            "base_amount": 10000,
            "discount_amount": 500,
            "gst_rate": 18,
            "govt_fee": 600,
            "method": "upi",
        },
    )
    assert pay.status_code == 201, pay.text
    pay_id = pay.json()["id"]
    assert Decimal(pay.json()["amount"]) == Decimal("11810.00")
    assert Decimal(pay.json()["cgst_amount"]) == Decimal("855.00")

    # 3. Immutable refund adjustment reconciles invoice balance
    over_refund = client.post(
        f"/api/v1/payments/{pay_id}/adjustments",
        headers=h,
        json={"adjustment_type": "refund", "amount": 99999, "reason": "Too large"},
    )
    assert over_refund.status_code == 400

    adj = client.post(
        f"/api/v1/payments/{pay_id}/adjustments",
        headers=h,
        json={"adjustment_type": "refund", "amount": 1810, "reason": "Govt fee refunded"},
    )
    assert adj.status_code == 201, adj.text
    adjs = client.get(f"/api/v1/payments/{pay_id}/adjustments", headers=h).json()
    assert len(adjs) == 1

    # Verified revenue = 11810 - 1810 = 10000.00!
    # 4. Expenses CRUD & net operating balance
    exp = client.post(
        "/api/v1/expenses",
        headers=h,
        json={"category": "fuel", "description": "Petrol refill", "amount": 2500, "payment_method": "upi", "expense_date": date.today().isoformat()},
    )
    assert exp.status_code == 201, exp.text
    summary = client.get("/api/v1/expenses/summary", headers=h).json()
    assert Decimal(summary["verified_revenue"]) == Decimal("10000.00")
    assert Decimal(summary["total_expenses"]) == Decimal("2500.00")
    assert Decimal(summary["net_operating_balance"]) == Decimal("7500.00")

    # 5. Vehicle maintenance CRUD + summary
    mnt = client.post(
        "/api/v1/maintenance",
        headers=h,
        json={
            "vehicle_id": veh["id"],
            "category": "service",
            "description": "10k km periodic service",
            "service_date": date.today().isoformat(),
            "next_service_date": (date.today() + timedelta(days=15)).isoformat(),
            "cost": 3200,
            "odometer_km": 10200,
            "provider": "Authorised Garage",
        },
    )
    assert mnt.status_code == 201, mnt.text
    msum = client.get("/api/v1/maintenance/summary", headers=h).json()
    assert Decimal(msum["total_cost"]) == Decimal("3200.00")
    assert len(msum["upcoming_reminders"]) == 1

    # 6. Optimized single-query dashboard summary reflects real financials & enquiries
    dash = client.get("/api/v1/reports/dashboard", headers=h).json()
    assert Decimal(dash["total_revenue_collected"]) == Decimal("10000.00")
    assert Decimal(dash["total_expenses"]) == Decimal("2500.00")
    assert Decimal(dash["net_operating_balance"]) == Decimal("7500.00")


def test_student_invitation_activation_and_reset_password(
    client: TestClient,
    db_session: Session,
    token_factory,
) -> None:
    school, _, h = _setup_school_owner(db_session, token_factory, "inv-school", "own@inv.in")
    st = client.post(
        "/api/v1/students",
        headers=h,
        json={"full_name": "Neha Patil", "phone": "9800112233", "email": "neha@student.in"},
    ).json()

    inv = client.post(f"/api/v1/students/{st['id']}/invite", headers=h)
    assert inv.status_code == 201, inv.text
    token = inv.json()["activation_path"].split("token=", 1)[1]

    # Invalid token fails cleanly
    assert client.post(
        "/api/v1/auth/student-activate",
        json={"token": "invalid-token-1234567890", "password": "StudentPassword1!"},
    ).status_code == 400

    # Valid single-use activation links to EXISTING student record
    act = client.post(
        "/api/v1/auth/student-activate",
        json={"token": token, "password": "StudentPassword1!"},
    )
    assert act.status_code == 200, act.text

    # Re-use rejected (single-use!)
    reuse = client.post(
        "/api/v1/auth/student-activate",
        json={"token": token, "password": "StudentPassword1!"},
    )
    assert reuse.status_code == 400

    # Still only 1 student record in school (zero duplicates!)
    all_students = client.get("/api/v1/students", headers=h).json()
    assert all_students["total"] == 1
    assert all_students["items"][0]["user_id"] is not None

    # Password recovery reset rejects expired/invalid tokens and accepts valid ones
    bad_rp = client.post(
        "/api/v1/auth/reset-password",
        json={"recovery_token": "expired-fake-token-12345", "new_password": "NewPassword123!"},
    )
    assert bad_rp.status_code == 401

    ok_rp = client.post(
        "/api/v1/auth/reset-password",
        json={"recovery_token": "valid-supabase-recovery-token-abc", "new_password": "NewPassword123!"},
    )
    assert ok_rp.status_code == 200


def test_public_schools_and_enquiry_persistence(
    client: TestClient,
    db_session: Session,
    token_factory,
) -> None:
    school, _, owner_h = _setup_school_owner(db_session, token_factory, "pub-enq-school", "own@pubenq.in")
    course = client.post(
        "/api/v1/courses",
        headers=owner_h,
        json={"name": "Car Complete", "code": "CAR-CMP", "base_fee": 9000, "total_lessons": 20},
    ).json()

    # Public school list exposes minimal safe fields only
    schools = client.get("/api/v1/public/schools")
    assert schools.status_code == 200
    items = schools.json()
    assert len(items) == 1
    assert set(items[0].keys()) == {"id", "name", "slug", "city"}

    # Honeypot spam rejected cleanly
    spam = client.post(
        "/api/v1/public/enquiries",
        json={"school_id": str(school.id), "full_name": "Bot", "phone": "9876543210", "website": "https://spam.invalid"},
    )
    assert spam.status_code == 400

    # Valid enquiry persists in DB and appears in Owner Enquiries list
    sub = client.post(
        "/api/v1/public/enquiries",
        json={
            "school_id": str(school.id),
            "full_name": "Ananya Joshi",
            "phone": "9876501234",
            "email": "ananya@example.com",
            "course_name": course["name"],
            "notes": "Morning batch preferred",
        },
    )
    assert sub.status_code == 201, sub.text
    assert sub.json()["school_id"] == str(school.id)
    assert sub.json()["reference"].startswith("ENQ-")

    listed = client.get("/api/v1/enquiries", headers=owner_h).json()
    assert listed["total"] == 1
    assert listed["items"][0]["full_name"] == "Ananya Joshi"
    assert listed["items"][0]["source"] == "Website"
    assert listed["items"][0]["interested_course_id"] == course["id"]

