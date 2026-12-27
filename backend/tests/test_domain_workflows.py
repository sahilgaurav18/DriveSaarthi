"""End-to-end tests covering all DriveSaarthi domain workflows."""

from __future__ import annotations

import uuid
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.base import UserRole
from app.models.user import User
from tests.conftest import create_user_and_membership


def test_full_driving_school_lifecycle(
    client: TestClient,
    db_session: Session,
    token_factory,
) -> None:
    # 1. Create owner user and register a driving school
    owner, _ = create_user_and_membership(
        db_session,
        email="founder@saarthidrive.in",
        full_name="Priya Mehta",
    )
    owner_h = {"Authorization": f"Bearer {token_factory(owner.auth_user_id)}"}

    school_res = client.post(
        "/api/v1/schools/register",
        headers=owner_h,
        json={
            "name": "Saarthi Motor Training School",
            "city": "Pune",
            "state": "Maharashtra",
            "rto_code": "MH-12",
            "phone": "+919800011223",
        },
    )
    assert school_res.status_code == 201
    school_body = school_res.json()
    school_id = school_body["id"]
    for removed in ("logo_url", "operating_hours", "settings"):
        assert removed not in school_body

    # 2. Create course package
    course_res = client.post(
        "/api/v1/courses",
        headers=owner_h,
        json={
            "name": "Four Wheeler Comprehensive",
            "code": "4W-COMP",
            "vehicle_category": "four_wheeler",
            "duration_days": 30,
            "total_lessons": 10,
            "lesson_duration_minutes": 60,
            "base_fee": "8000.00",
        },
    )
    assert course_res.status_code == 201
    course_id = course_res.json()["id"]

    # 3. Create instructor (with expiring licence in 10 days for expiry alerts)
    inst_user, _ = create_user_and_membership(
        db_session,
        email="instructor@saarthidrive.in",
        full_name="Vikram Rao",
    )
    client.post(
        "/api/v1/schools/members",
        headers=owner_h,
        json={"user_email": "instructor@saarthidrive.in", "role": "instructor"},
    )
    inst_res = client.post(
        "/api/v1/instructors",
        headers=owner_h,
        json={
            "user_id": str(inst_user.id),
            "employee_code": "INS-01",
            "full_name": "Vikram Rao",
            "phone": "+919811122233",
            "licence_number": "MH1220200012345",
            "licence_expiry": (date.today() + timedelta(days=10)).isoformat(),
            "max_daily_lessons": 2,
        },
    )
    assert inst_res.status_code == 201
    instructor_id = inst_res.json()["id"]

    # 4. Add vehicle (with insurance expiring in 15 days)
    veh_res = client.post(
        "/api/v1/vehicles",
        headers=owner_h,
        json={
            "registration_number": "MH12AB1234",
            "make": "Maruti Suzuki",
            "model": "Swift",
            "year": 2024,
            "vehicle_type": "four_wheeler",
            "transmission": "manual",
            "dual_control": True,
            "insurance_expiry": (date.today() + timedelta(days=15)).isoformat(),
        },
    )
    assert veh_res.status_code == 201
    vehicle_id = veh_res.json()["id"]

    # 5. Register student & link user account
    signup = client.post(
        "/api/v1/auth/register-student",
        json={
            "email": "student@saarthidrive.in",
            "password": "StudentPassword123",
            "full_name": "Riya Kulkarni",
            "phone": "+919822233344",
            "terms_accepted": True,
        },
    )
    assert signup.status_code == 201, signup.text
    stud_user = db_session.execute(
        select(User).where(User.email == "student@saarthidrive.in")
    ).scalar_one()
    client.post(
        "/api/v1/schools/members",
        headers=owner_h,
        json={"user_email": "student@saarthidrive.in", "role": "student"},
    )
    stud_res = client.post(
        "/api/v1/students",
        headers=owner_h,
        json={
            "full_name": "Riya Kulkarni",
            "email": "student@saarthidrive.in",
            "phone": "+919822233344",
        },
    )
    assert stud_res.status_code == 201
    student_id = stud_res.json()["id"]
    linked = client.post(
        f"/api/v1/students/{student_id}/link-registration",
        headers=owner_h,
        json={"email": "student@saarthidrive.in"},
    )
    assert linked.status_code == 200, linked.text

    # 6. Enroll student -> auto-creates invoice
    enr_res = client.post(
        f"/api/v1/students/{student_id}/enrollments",
        headers=owner_h,
        json={
            "course_id": course_id,
            "assigned_instructor_id": instructor_id,
            "discount_amount": "500.00",
            "auto_create_invoice": True,
        },
    )
    assert enr_res.status_code == 201
    enrollment_id = enr_res.json()["id"]
    assert enr_res.json()["status"] == "paused"
    confirmed = client.patch(
        f"/api/v1/students/{student_id}/admission",
        headers=owner_h,
        json={
            "admission_status": "admitted",
            "confirmation_note": "Admission requirements checked by school staff.",
        },
    )
    assert confirmed.status_code == 200, confirmed.text

    invoices = client.get("/api/v1/payments/invoices", headers=owner_h).json()["items"]
    assert len(invoices) == 1
    invoice_id = invoices[0]["id"]
    # 8000.00 - 500.00 discount = 7500.00 taxable + 18% GST (1350.00) = 8850.00
    assert Decimal(invoices[0]["tax_amount"]) == Decimal("1350.00")
    assert Decimal(invoices[0]["total_amount"]) == Decimal("8850.00")
    assert invoices[0]["status"] == "issued"

    # 7. Schedule lesson & verify conflict detection
    slot1_start = (datetime.now(timezone.utc) + timedelta(days=1)).replace(
        hour=9, minute=0, second=0, microsecond=0
    )
    slot1_end = slot1_start + timedelta(hours=1)
    b1_res = client.post(
        "/api/v1/bookings",
        headers=owner_h,
        json={
            "student_id": student_id,
            "enrollment_id": enrollment_id,
            "instructor_id": instructor_id,
            "vehicle_id": vehicle_id,
            "lesson_number": 1,
            "scheduled_start": slot1_start.isoformat(),
            "scheduled_end": slot1_end.isoformat(),
            "pickup_location": "School Gate",
        },
    )
    assert b1_res.status_code == 201
    booking_id = b1_res.json()["id"]

    # Overlapping booking for same instructor MUST return 409
    overlap = client.post(
        "/api/v1/bookings",
        headers=owner_h,
        json={
            "student_id": student_id,
            "instructor_id": instructor_id,
            "vehicle_id": vehicle_id,
            "scheduled_start": (slot1_start + timedelta(minutes=30)).isoformat(),
            "scheduled_end": (slot1_end + timedelta(minutes=30)).isoformat(),
        },
    )
    assert overlap.status_code == 409

    # 8. Instructor completes the lesson -> enrollment completed_lessons increments to 1
    inst_h = {"Authorization": f"Bearer {token_factory(inst_user.auth_user_id)}"}
    status_res = client.patch(
        f"/api/v1/bookings/{booking_id}/status",
        headers=inst_h,
        json={"status": "completed", "instructor_notes": "Smooth clutch control."},
    )
    assert status_res.status_code == 200

    # Student submits feedback & rating
    stud_h = {"Authorization": f"Bearer {token_factory(stud_user.auth_user_id)}"}
    fb_res = client.patch(
        f"/api/v1/bookings/{booking_id}/feedback",
        headers=stud_h,
        json={"rating": 5, "student_feedback": "Very patient instructor!"},
    )
    assert fb_res.status_code == 200

    # 9. Instructor records skill progress evaluation
    prog_res = client.post(
        "/api/v1/progress",
        headers=inst_h,
        json={
            "student_id": student_id,
            "enrollment_id": enrollment_id,
            "booking_id": booking_id,
            "skill_area": "Parallel Parking",
            "score": 82,
            "status": "competent",
            "strengths": "Mirror checks",
            "areas_to_improve": "Steering timing",
        },
    )
    assert prog_res.status_code == 201

    summary = client.get(f"/api/v1/progress/students/{student_id}", headers=stud_h)
    assert summary.status_code == 200
    assert summary.json()["completed_lessons"] == 1
    assert summary.json()["completion_percentage"] == 10.0
    assert summary.json()["average_score"] == 82.0

    # 10. Learner licence tracking
    ll_res = client.post(
        "/api/v1/licences",
        headers=owner_h,
        json={
            "student_id": student_id,
            "licence_type": "learner",
            "vehicle_class": "LMV",
            "rto_office": "MH-12 Pune",
            "status": "submitted",
        },
    )
    assert ll_res.status_code == 201
    licence_id = ll_res.json()["id"]

    upd_ll = client.patch(
        f"/api/v1/licences/{licence_id}",
        headers=owner_h,
        json={
            "status": "issued",
            "test_result": "passed",
            "licence_number": "MH12/LL/2026/0099",
            "issue_date": date.today().isoformat(),
            "expiry_date": (date.today() + timedelta(days=180)).isoformat(),
        },
    )
    assert upd_ll.status_code == 200
    assert upd_ll.json()["status"] == "issued"

    # 11. Partial then full payment reconciliation
    p1 = client.post(
        "/api/v1/payments",
        headers=owner_h,
        json={
            "student_id": student_id,
            "invoice_id": invoice_id,
            "amount": "3000.00",
            "method": "upi",
            "transaction_reference": "UTR-123",
        },
    )
    assert p1.status_code == 201
    inv_after_p1 = client.get("/api/v1/payments/invoices", headers=owner_h).json()["items"][0]
    assert inv_after_p1["status"] == "partially_paid"
    assert Decimal(inv_after_p1["balance_due"]) == Decimal("5850.00")

    p2 = client.post(
        "/api/v1/payments",
        headers=owner_h,
        json={
            "student_id": student_id,
            "invoice_id": invoice_id,
            "amount": "5850.00",
            "method": "card",
        },
    )
    assert p2.status_code == 201
    inv_after_p2 = client.get("/api/v1/payments/invoices", headers=owner_h).json()["items"][0]
    assert inv_after_p2["status"] == "paid"
    assert Decimal(inv_after_p2["balance_due"]) == Decimal("0.00")

    # Student can see own payments; instructor cannot
    assert client.get("/api/v1/payments", headers=stud_h).json()["total"] == 2
    assert client.get("/api/v1/payments", headers=inst_h).status_code == 403

    # 12. Notifications & mark read
    notif = client.post(
        "/api/v1/notifications",
        headers=owner_h,
        json={
            "recipient_user_id": str(stud_user.id),
            "student_id": student_id,
            "channel": "in_app",
            "category": "booking_reminder",
            "title": "Lesson Tomorrow",
            "message": "Your driving lesson starts at 9:00 AM.",
        },
    )
    assert notif.status_code == 201
    notif_id = notif.json()["id"]
    mark = client.patch(f"/api/v1/notifications/{notif_id}/read", headers=stud_h)
    assert mark.status_code == 200
    assert mark.json()["status"] == "read"

    # 13. Reports & expiry alerts
    dash = client.get("/api/v1/reports/dashboard", headers=owner_h)
    assert dash.status_code == 200
    d = dash.json()
    assert d["total_students"] == 1
    assert Decimal(d["total_revenue_collected"]) == Decimal("8850.00")
    assert Decimal(d["pending_fees_balance"]) == Decimal("0.00")
    assert d["expiring_documents_30_days"] == 2  # instructor licence + vehicle insurance

    rev = client.get("/api/v1/reports/revenue", headers=owner_h)
    assert rev.status_code == 200
    assert Decimal(rev.json()["by_method"]["upi"]) == Decimal("3000.00")
    assert Decimal(rev.json()["by_method"]["card"]) == Decimal("5850.00")

    util = client.get("/api/v1/reports/instructors", headers=owner_h)
    assert util.status_code == 200
    assert util.json()[0]["completed_lessons"] == 1
    assert util.json()[0]["average_rating"] == 5.0

    # 14. Storage upload, signed URL, and cross-tenant denial
    up = client.post(
        "/api/v1/files/upload",
        headers=owner_h,
        data={"category": "id_proofs"},
        files={"file": ("aadhar.pdf", b"%PDF-1.4 sample content", "application/pdf")},
    )
    assert up.status_code == 201
    uploaded_path = up.json()["path"]
    assert uploaded_path.startswith(f"{school_id}/id_proofs/")
    assert up.json()["signed_url"]

    # Attempt cross-tenant signed URL MUST return 403
    evil_path = f"{uuid.uuid4()}/id_proofs/stolen.pdf"
    bad_sign = client.post(
        "/api/v1/files/signed-url",
        headers=owner_h,
        json={"path": evil_path, "expires_in": 300},
    )
    assert bad_sign.status_code == 403


def test_storage_headers_support_sb_secret_and_legacy_jwt() -> None:
    from app.services.storage import SupabaseStorageService

    modern = SupabaseStorageService()
    assert modern._auth_headers("sb_secret_example123") == {"apikey": "sb_secret_example123"}
    assert "Authorization" not in modern._auth_headers("sb_secret_example123")

    legacy = modern._auth_headers("eyJhbGciOiJIUzI1NiJ9.payload.sig")
    assert legacy["apikey"] == "eyJhbGciOiJIUzI1NiJ9.payload.sig"
    assert legacy["Authorization"] == "Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig"
