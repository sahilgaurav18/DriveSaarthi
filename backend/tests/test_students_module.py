"""Tests for Student CRUD, enrollment enrichment, deactivation sync, and tenant/instructor isolation."""

from __future__ import annotations

import uuid

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.base import UserRole
from app.models.school import School, SchoolMember
from app.models.user import User
from tests.conftest import create_user_and_membership


def _setup_school(client: TestClient, db_session: Session, token_factory, slug: str):
    owner, _ = create_user_and_membership(
        db_session, email=f"owner@{slug}.in", full_name=f"Owner {slug}"
    )
    headers = {"Authorization": f"Bearer {token_factory(owner.auth_user_id, email=owner.email)}"}
    school = client.post(
        "/api/v1/schools/register",
        json={"name": f"School {slug}", "city": "Pune"},
        headers=headers,
    )
    assert school.status_code == 201
    school_id = school.json()["id"]
    headers["X-School-Id"] = school_id
    return owner, school_id, headers


def test_student_lifecycle_enrollment_enrichment_and_isolation(
    client: TestClient,
    db_session: Session,
    token_factory,
) -> None:
    _, school_a, owner_a = _setup_school(client, db_session, token_factory, "stda")
    _, school_b, owner_b = _setup_school(client, db_session, token_factory, "stdb")

    course = client.post(
        "/api/v1/courses",
        json={"name": "Car Learner", "code": "CAR-1", "total_lessons": 20, "base_fee": "7500.00"},
        headers=owner_a,
    ).json()
    unverified_link = client.post(
        "/api/v1/students",
        json={
            "user_id": str(uuid.uuid4()),
            "full_name": "Unverified Link",
            "phone": "9822009998",
            "email": "unverified@stda.in",
        },
        headers=owner_a,
    )
    assert unverified_link.status_code == 422
    unapproved_status = client.post(
        "/api/v1/students",
        json={
            "full_name": "Premature Active",
            "phone": "9822009997",
            "status": "active",
        },
        headers=owner_a,
    )
    assert unapproved_status.status_code == 422

    inst_a = client.post(
        "/api/v1/instructors",
        json={"full_name": "Inst A", "phone": "9822000101"},
        headers=owner_a,
    ).json()
    inst_b = client.post(
        "/api/v1/instructors",
        json={"full_name": "Inst B", "phone": "9822000102"},
        headers=owner_b,
    ).json()

    # 1. Create Student + verify defaults
    st = client.post(
        "/api/v1/students",
        json={"full_name": "Rohan Kulkarni", "phone": "9822009999", "email": "rohan@stda.in"},
        headers=owner_a,
    )
    assert st.status_code == 201, st.text
    student_id = st.json()["id"]
    assert st.json()["course_id"] is None

    # 2. Cross-school instructor assignment MUST fail with 404
    bad_enr = client.post(
        f"/api/v1/students/{student_id}/enrollments",
        json={"course_id": course["id"], "assigned_instructor_id": inst_b["id"]},
        headers=owner_a,
    )
    assert bad_enr.status_code == 404

    # 3. Enroll student with valid course & instructor in School A
    enr = client.post(
        f"/api/v1/students/{student_id}/enrollments",
        json={
            "course_id": course["id"],
            "assigned_instructor_id": inst_a["id"],
            "agreed_fee": "7500.00",
            "auto_create_invoice": True,
        },
        headers=owner_a,
    )
    assert enr.status_code == 201, enr.text
    assert enr.json()["status"] == "paused"
    enrollment_id = enr.json()["id"]

    # 4. GET /students returns enriched course + instructor + fee + lessons
    fetched = client.get(f"/api/v1/students/{student_id}", headers=owner_a)
    assert fetched.status_code == 200
    body = fetched.json()
    assert body["enrollment_id"] == enrollment_id
    assert body["course_id"] == course["id"]
    assert body["course_name"] == "Car Learner"
    assert body["assigned_instructor_id"] == inst_a["id"]
    assert float(body["agreed_fee"]) == 7500.0
    assert body["total_lessons"] == 20

    # 5. Reassign to cross-school instructor on PATCH enrollment MUST fail with 404
    bad_patch = client.patch(
        f"/api/v1/students/{student_id}/enrollments/{enrollment_id}",
        json={"assigned_instructor_id": inst_b["id"]},
        headers=owner_a,
    )
    assert bad_patch.status_code == 404

    # 6. Cross-school owner B CANNOT list or view School A student
    assert client.get("/api/v1/students", headers=owner_b).json()["total"] == 0
    assert client.get(f"/api/v1/students/{student_id}", headers=owner_b).status_code == 404

    # 7. Deactivate student (`status="dropped"`) persists
    upd = client.patch(
        f"/api/v1/students/{student_id}",
        json={"status": "dropped", "notes": "Paused training"},
        headers=owner_a,
    )
    assert upd.status_code == 200
    assert upd.json()["status"] == "dropped"

    # 8. Delete student with linked invoice returns 409 Conflict
    del_res = client.delete(f"/api/v1/students/{student_id}", headers=owner_a)
    assert del_res.status_code == 409


def test_staff_must_approve_registered_user_admission_link(
    client: TestClient,
    db_session: Session,
    token_factory,
) -> None:
    _, school_id, owner_headers = _setup_school(client, db_session, token_factory, "link")
    student = client.post(
        "/api/v1/students",
        json={"full_name": "Aditi Mehta", "phone": "9811002200", "email": "aditi@registered.in"},
        headers=owner_headers,
    )
    assert student.status_code == 201
    student_id = student.json()["id"]

    registered = User(
        auth_user_id=uuid.uuid4(),
        email="aditi@registered.in",
        full_name="Aditi Mehta",
        phone="9811002200",
        is_active=True,
        is_super_admin=False,
    )
    db_session.add(registered)
    db_session.commit()

    linked = client.post(
        f"/api/v1/students/{student_id}/link-registration",
        json={"email": "aditi@registered.in"},
        headers=owner_headers,
    )
    assert linked.status_code == 200, linked.text
    assert linked.json()["user_id"] is not None

    duplicate = client.post(
        f"/api/v1/students/{student_id}/link-registration",
        json={"email": "aditi@registered.in"},
        headers=owner_headers,
    )
    assert duplicate.status_code == 409

    member = db_session.execute(
        select(SchoolMember).where(
            SchoolMember.school_id == uuid.UUID(school_id),
            SchoolMember.user_id == registered.id,
            SchoolMember.role == UserRole.STUDENT.value,
        )
    ).scalar_one_or_none()
    assert member is not None

