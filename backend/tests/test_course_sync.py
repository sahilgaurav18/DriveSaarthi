"""End-to-end verification of all 10 Owner <-> Student course synchronization scenarios."""

from __future__ import annotations

import uuid
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.base import EnrollmentStatus, UserRole
from app.models.course import Course
from app.models.instructor import Instructor
from app.models.school import School, SchoolMember
from app.models.student import Enrollment, Student
from app.models.user import User


def _hdr(token_factory, uid: uuid.UUID, email: str, school_id: uuid.UUID) -> dict[str, str]:
    return {
        "Authorization": f"Bearer {token_factory(uid, email=email)}",
        "X-School-Id": str(school_id),
    }


def _seed(db: Session) -> dict:
    owner_a_u = User(auth_user_id=uuid.uuid4(), email="own.csa@example.com", full_name="Owner A", is_active=True)
    owner_b_u = User(auth_user_id=uuid.uuid4(), email="own.csb@example.com", full_name="Owner B", is_active=True)
    inst_u = User(auth_user_id=uuid.uuid4(), email="inst.csa@example.com", full_name="Inst A", is_active=True)
    stu_u = User(auth_user_id=uuid.uuid4(), email="stu.csa@example.com", full_name="Student A", is_active=True, registration_role="student")
    school_a = School(name="School A", slug="cs-school-a", city="Pune", country="India", is_active=True, default_gst_rate=Decimal("18.00"))
    school_b = School(name="School B", slug="cs-school-b", city="Delhi", country="India", is_active=True)
    db.add_all([school_a, school_b, owner_a_u, owner_b_u, inst_u, stu_u])
    db.flush()
    db.add_all([
        SchoolMember(school_id=school_a.id, user_id=owner_a_u.id, role=UserRole.SCHOOL_OWNER.value, is_active=True),
        SchoolMember(school_id=school_b.id, user_id=owner_b_u.id, role=UserRole.SCHOOL_OWNER.value, is_active=True),
        SchoolMember(school_id=school_a.id, user_id=inst_u.id, role=UserRole.INSTRUCTOR.value, is_active=True),
        SchoolMember(school_id=school_a.id, user_id=stu_u.id, role=UserRole.STUDENT.value, is_active=True),
    ])
    inst = Instructor(
        school_id=school_a.id,
        user_id=inst_u.id,
        employee_code="CS-INST-1",
        full_name="Trainer A",
        email=inst_u.email,
        phone="9800010001",
        licence_number="CS-DL-1",
        is_active=True,
    )
    existing_course = Course(
        school_id=school_a.id,
        name="Legacy Enrolled Course",
        code="CS-LEG-1",
        description="Already enrolled course",
        vehicle_category="four_wheeler",
        duration_days=20,
        total_lessons=10,
        lesson_duration_minutes=45,
        base_fee=Decimal("5000.00"),
        is_active=True,
    )
    school_b_course = Course(
        school_id=school_b.id,
        name="Secret School B Course",
        code="CS-B-1",
        vehicle_category="two_wheeler",
        duration_days=10,
        total_lessons=5,
        lesson_duration_minutes=45,
        base_fee=Decimal("2500.00"),
        is_active=True,
    )
    stu = Student(
        school_id=school_a.id,
        user_id=stu_u.id,
        admission_number="CS-ADM-01",
        full_name="Student A",
        email=stu_u.email,
        phone="9800020001",
        status="active",
        admission_status="admitted",
    )
    db.add_all([inst, existing_course, school_b_course, stu])
    db.flush()
    db.add(
        Enrollment(
            school_id=school_a.id,
            student_id=stu.id,
            course_id=existing_course.id,
            assigned_instructor_id=inst.id,
            agreed_fee=Decimal("5000.00"),
            completed_lessons=4,
            status=EnrollmentStatus.ACTIVE.value,
        )
    )
    db.commit()
    return {
        "school_a": school_a,
        "school_b": school_b,
        "owner_a_u": owner_a_u,
        "owner_b_u": owner_b_u,
        "inst_u": inst_u,
        "stu_u": stu_u,
        "inst": inst,
        "stu": stu,
        "existing_course": existing_course,
        "school_b_course": school_b_course,
    }


def test_owner_student_course_synchronization_all_10_scenarios(
    client: TestClient,
    db_session: Session,
    token_factory,
) -> None:
    d = _seed(db_session)
    own_a = _hdr(token_factory, d["owner_a_u"].auth_user_id, d["owner_a_u"].email, d["school_a"].id)
    own_b = _hdr(token_factory, d["owner_b_u"].auth_user_id, d["owner_b_u"].email, d["school_b"].id)
    inst_h = _hdr(token_factory, d["inst_u"].auth_user_id, d["inst_u"].email, d["school_a"].id)
    stu_h = _hdr(token_factory, d["stu_u"].auth_user_id, d["stu_u"].email, d["school_a"].id)

    # 1. Owner creates & publishes a course -> Student sees it in Available Courses (separate from Enrolled)
    created = client.post(
        "/api/v1/courses",
        json={
            "name": "Highway Mastery Course",
            "code": "CS-HWY-1",
            "description": "Original highway description",
            "vehicle_category": "four_wheeler",
            "duration_days": 15,
            "total_lessons": 8,
            "lesson_duration_minutes": 60,
            "base_fee": "4000.00",
            "is_active": True,
        },
        headers=own_a,
    )
    assert created.status_code == 201, created.text
    cid = created.json()["id"]

    ov1 = client.get("/api/v1/students/me/overview", headers=stu_h).json()
    avail_ids = {c["id"] for c in ov1["available_courses"]}
    enrolled_ids = {e["course_id"] for e in ov1["enrollments"]}
    assert cid in avail_ids
    assert cid not in enrolled_ids
    assert str(d["existing_course"].id) in enrolled_ids
    assert str(d["existing_course"].id) not in avail_ids

    # 2 & 3. Owner updates fees & description -> Student immediately sees updated fee & description
    upd = client.patch(
        f"/api/v1/courses/{cid}",
        json={"base_fee": "4500.00", "description": "Updated highway syllabus with night driving"},
        headers=own_a,
    )
    assert upd.status_code == 200
    ov2 = client.get("/api/v1/students/me/overview", headers=stu_h).json()
    matched = next(c for c in ov2["available_courses"] if c["id"] == cid)
    assert Decimal(str(matched["base_fee"])) == Decimal("4500.00")
    assert matched["description"] == "Updated highway syllabus with night driving"

    # 9. Instructor sees ONLY assigned courses (not unassigned Highway Mastery)
    inst_courses = client.get("/api/v1/courses", headers=inst_h)
    assert inst_courses.status_code == 200
    inst_cids = {c["id"] for c in inst_courses.json()["items"]}
    assert str(d["existing_course"].id) in inst_cids
    assert cid not in inst_cids
    assert client.get(f"/api/v1/courses/{cid}", headers=inst_h).status_code == 404

    # 10. Tenant isolation: School B cannot see School A courses or students; Student A cannot see School B
    assert str(d["school_b_course"].id) not in avail_ids
    assert client.get(f"/api/v1/courses/{cid}", headers=own_b).status_code == 404
    assert client.get(f"/api/v1/courses/{d['school_b_course'].id}", headers=stu_h).status_code == 404
    assert client.get("/api/v1/students", headers=own_b).json()["total"] == 0

    # 4 & 5. Owner unpublishes legacy enrolled course -> removed from available list & GET /courses for student,
    #        while existing enrollment history remains fully accessible!
    unpub_legacy = client.patch(
        f"/api/v1/courses/{d['existing_course'].id}",
        json={"is_active": False},
        headers=own_a,
    )
    assert unpub_legacy.status_code == 200
    # Student cannot discover unpublished courses via ?is_active=false bypass
    stu_courses = client.get("/api/v1/courses?is_active=false", headers=stu_h).json()["items"]
    assert all(c["is_active"] is True for c in stu_courses)
    assert str(d["existing_course"].id) not in {c["id"] for c in stu_courses}
    # Yet existing enrollment history remains intact & accessible
    ov3 = client.get("/api/v1/students/me/overview", headers=stu_h).json()
    assert any(e["course_id"] == str(d["existing_course"].id) for e in ov3["enrollments"])
    assert client.get(f"/api/v1/courses/{d['existing_course'].id}", headers=stu_h).status_code == 200

    # 6. Student purchases Highway Mastery -> creates PAUSED enrollment + issued invoice (4500 + 18% GST = 5310)
    order = client.post(
        "/api/v1/students/me/course-orders",
        json={"course_id": cid},
        headers=stu_h,
    )
    assert order.status_code == 201, order.text
    enr_id = order.json()["enrollment"]["id"]
    inv_id = order.json()["invoice"]["id"]
    total_due = Decimal(str(order.json()["invoice"]["total_amount"]))
    assert total_due == Decimal("5310.00")
    assert order.json()["enrollment"]["status"] == "paused"

    # 8. Failed payment does NOT activate enrollment
    fail_pay = client.post(
        "/api/v1/payments",
        json={
            "student_id": str(d["stu"].id),
            "invoice_id": inv_id,
            "amount": str(total_due),
            "method": "upi",
            "status": "failed",
            "transaction_reference": "FAIL-CS-1",
        },
        headers=own_a,
    )
    assert fail_pay.status_code == 201
    ov_fail = client.get("/api/v1/students/me/overview", headers=stu_h).json()
    assert next(e for e in ov_fail["enrollments"] if e["id"] == enr_id)["status"] == "paused"

    # 7. Verified completed payment automatically activates the enrollment
    ok_pay = client.post(
        "/api/v1/payments",
        json={
            "student_id": str(d["stu"].id),
            "invoice_id": inv_id,
            "amount": str(total_due),
            "method": "upi",
            "status": "completed",
            "transaction_reference": "OK-CS-1",
        },
        headers=own_a,
    )
    assert ok_pay.status_code == 201
    ov_ok = client.get("/api/v1/students/me/overview", headers=stu_h).json()
    hwy_enr = next(e for e in ov_ok["enrollments"] if e["id"] == enr_id)
    assert hwy_enr["status"] == "active"
    assert hwy_enr["payment_status"] == "paid"
    assert cid not in {c["id"] for c in ov_ok["available_courses"]}
    # Unpublish Highway Mastery -> no longer available for new students, history stays for enrolled student
    assert client.patch(f"/api/v1/courses/{cid}", json={"is_active": False}, headers=own_a).status_code == 200
    assert client.get(f"/api/v1/courses/{cid}", headers=stu_h).status_code == 200
