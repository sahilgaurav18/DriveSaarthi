"""Tests for Staff/Instructor provisioning, login access control, and instructor student isolation."""

from __future__ import annotations

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.base import UserRole
from app.models.school import School
from tests.conftest import create_user_and_membership


def _setup_school_and_owner(client: TestClient, db_session: Session, token_factory, slug: str):
    owner, _ = create_user_and_membership(
        db_session,
        email=f"owner@{slug}.in",
        full_name=f"Owner {slug}",
    )
    owner_headers = {"Authorization": f"Bearer {token_factory(owner.auth_user_id, email=owner.email)}"}
    school_res = client.post(
        "/api/v1/schools/register",
        json={"name": f"Driving School {slug}", "city": "Pune"},
        headers=owner_headers,
    )
    assert school_res.status_code == 201
    school_id = school_res.json()["id"]
    owner_headers["X-School-Id"] = school_id
    return owner, school_id, owner_headers


def test_staff_provisioning_rbac_and_deactivation(
    client: TestClient,
    db_session: Session,
    token_factory,
) -> None:
    _, school_id, owner_headers = _setup_school_and_owner(client, db_session, token_factory, "s1")

    # 1. Create Staff WITH login access (password must never leak back)
    res = client.post(
        "/api/v1/schools/staff",
        json={
            "full_name": "Sneha Kulkarni",
            "email": "sneha@s1.in",
            "phone": "9822001122",
            "create_login": True,
            "temp_password": "TempPassword123!",
        },
        headers=owner_headers,
    )
    assert res.status_code == 201, res.text
    staff_member = res.json()
    assert staff_member["role"] == "staff"
    assert staff_member["has_login_account"] is True
    assert staff_member["is_active"] is True
    assert "temp_password" not in staff_member
    assert "password" not in str(staff_member).lower()

    # 2. Verify persistence in GET /api/v1/schools/members
    members_res = client.get("/api/v1/schools/members", headers=owner_headers)
    assert members_res.status_code == 200
    assert any(m["user_email"] == "sneha@s1.in" and m["role"] == "staff" for m in members_res.json())

    # 3. Duplicate email in same school returns 409
    dup = client.post(
        "/api/v1/schools/staff",
        json={
            "full_name": "Sneha Duplicate",
            "email": "sneha@s1.in",
            "phone": "9822001122",
            "create_login": False,
        },
        headers=owner_headers,
    )
    assert dup.status_code == 409

    # 4. Staff login token works on school endpoints, blocked on Owner-only staff creation
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "sneha@s1.in", "password": "TempPassword123!"},
    )
    assert login.status_code == 200
    # Note: mock transport generates uid via uuid5(NAMESPACE_DNS, email); in real Supabase it matches auth_user_id.
    from app.models.user import User
    from sqlalchemy import select
    staff_user = db_session.execute(select(User).where(User.email == "sneha@s1.in")).scalar_one()
    staff_headers = {
        "Authorization": f"Bearer {token_factory(staff_user.auth_user_id, email='sneha@s1.in')}",
        "X-School-Id": school_id,
    }
    assert client.get("/api/v1/schools/current", headers=staff_headers).status_code == 200
    assert client.post(
        "/api/v1/schools/staff",
        json={"full_name": "Nope", "email": "nope@s1.in", "phone": "9999999999"},
        headers=staff_headers,
    ).status_code == 403

    # 5. Profile-only staff cannot be activated before a password is set
    prof = client.post(
        "/api/v1/schools/staff",
        json={
            "full_name": "Prasad Desk",
            "email": "prasad@s1.in",
            "phone": "9822003344",
            "create_login": False,
        },
        headers=owner_headers,
    )
    assert prof.status_code == 201
    assert prof.json()["has_login_account"] is False
    assert prof.json()["is_active"] is False
    bad_act = client.patch(
        f"/api/v1/schools/members/{prof.json()['id']}/account",
        json={"is_active": True},
        headers=owner_headers,
    )
    assert bad_act.status_code == 400

    # 6. Deactivating staff immediately blocks their access (403)
    deact = client.patch(
        f"/api/v1/schools/members/{staff_member['id']}/account",
        json={"is_active": False},
        headers=owner_headers,
    )
    assert deact.status_code == 200
    assert deact.json()["is_active"] is False
    assert client.get("/api/v1/schools/current", headers=staff_headers).status_code == 403


def test_instructor_provisioning_isolation_and_tenant_boundary(
    client: TestClient,
    db_session: Session,
    token_factory,
) -> None:
    _, school_a_id, owner_a = _setup_school_and_owner(client, db_session, token_factory, "schoola")
    _, school_b_id, owner_b = _setup_school_and_owner(client, db_session, token_factory, "schoolb")

    # 1. Create Instructor WITH login access in School A
    ins_res = client.post(
        "/api/v1/instructors",
        json={
            "full_name": "Anjali Patil",
            "email": "anjali@schoola.in",
            "phone": "9822112233",
            "specializations": ["Car Learner"],
            "working_hours": {"shift_start": "07:00", "shift_end": "15:00", "days": ["Mon", "Wed", "Fri"]},
            "create_login": True,
            "login_email": "anjali@schoola.in",
            "temp_password": "InstPassword123!",
        },
        headers=owner_a,
    )
    assert ins_res.status_code == 201, ins_res.text
    instructor = ins_res.json()
    assert instructor["has_login_account"] is True
    assert instructor["login_active"] is True
    assert instructor["user_id"] is not None

    # 2. Verify School B owner CANNOT see School A instructor
    assert client.get("/api/v1/instructors", headers=owner_b).json()["total"] == 0
    assert client.get(f"/api/v1/instructors/{instructor['id']}", headers=owner_b).status_code == 404

    # 3. Create Course + 2 Students (assign ONLY student 1 to Anjali)
    course = client.post(
        "/api/v1/courses",
        json={"name": "Car Learner", "code": "CAR-L", "base_fee": "7500.00"},
        headers=owner_a,
    ).json()
    s1 = client.post(
        "/api/v1/students",
        json={"full_name": "Assigned Student", "phone": "9000000001"},
        headers=owner_a,
    ).json()
    s2 = client.post(
        "/api/v1/students",
        json={"full_name": "Unassigned Student", "phone": "9000000002"},
        headers=owner_a,
    ).json()
    enr = client.post(
        f"/api/v1/students/{s1['id']}/enrollments",
        json={"course_id": course["id"], "assigned_instructor_id": instructor["id"]},
        headers=owner_a,
    )
    assert enr.status_code == 201
    approved = client.patch(
        f"/api/v1/students/{s1['id']}/admission",
        json={
            "admission_status": "admitted",
            "confirmation_note": "Admission and fee checks completed.",
        },
        headers=owner_a,
    )
    assert approved.status_code == 200, approved.text

    # 4. Instructor can see ONLY assigned student s1 (s2 returns 403!)
    from app.models.user import User
    from sqlalchemy import select
    inst_user = db_session.execute(select(User).where(User.email == "anjali@schoola.in")).scalar_one()
    inst_headers = {
        "Authorization": f"Bearer {token_factory(inst_user.auth_user_id, email='anjali@schoola.in')}",
        "X-School-Id": school_a_id,
    }
    listed = client.get("/api/v1/students", headers=inst_headers)
    assert listed.status_code == 200
    assert listed.json()["total"] == 1
    assert listed.json()["items"][0]["id"] == s1["id"]

    assert client.get(f"/api/v1/students/{s1['id']}", headers=inst_headers).status_code == 200
    assert client.get(f"/api/v1/students/{s2['id']}", headers=inst_headers).status_code == 403
    evaluation = client.post(
        "/api/v1/progress",
        headers=inst_headers,
        json={
            "student_id": s1["id"],
            "enrollment_id": enr.json()["id"],
            "instructor_id": instructor["id"],
            "skill_area": "Parking",
            "score": 70,
            "status": "competent",
        },
    )
    assert evaluation.status_code == 201, evaluation.text
    assert evaluation.json()["instructor_id"] == instructor["id"]
    assert client.post(
        "/api/v1/progress",
        headers=inst_headers,
        json={
            "student_id": s2["id"],
            "skill_area": "Parking",
            "score": 70,
            "status": "competent",
        },
    ).status_code == 403
    assert client.get(
        f"/api/v1/progress/students/{s2['id']}",
        headers=inst_headers,
    ).status_code == 403
    assert client.get(
        f"/api/v1/progress/students/{s1['id']}",
        headers=inst_headers,
    ).status_code == 200
    second_instructor = client.post(
        "/api/v1/instructors",
        headers=owner_a,
        json={
            "full_name": "Second Instructor",
            "phone": "9000000003",
        },
    )
    assert second_instructor.status_code == 201, second_instructor.text
    visible_instructors = client.get("/api/v1/instructors", headers=inst_headers)
    assert visible_instructors.status_code == 200
    assert visible_instructors.json()["total"] == 1
    assert visible_instructors.json()["items"][0]["id"] == instructor["id"]

    first_vehicle = client.post(
        "/api/v1/vehicles",
        headers=owner_a,
        json={
            "registration_number": "MH12IN1001",
            "make": "Maruti",
            "model": "Swift",
            "assigned_instructor_id": instructor["id"],
        },
    )
    second_vehicle = client.post(
        "/api/v1/vehicles",
        headers=owner_a,
        json={
            "registration_number": "MH12IN1002",
            "make": "Hyundai",
            "model": "i10",
        },
    )
    assert first_vehicle.status_code == 201, first_vehicle.text
    assert second_vehicle.status_code == 201, second_vehicle.text
    assert client.get("/api/v1/vehicles", headers=inst_headers).json()["total"] == 1
    assert client.get(f"/api/v1/vehicles/{first_vehicle.json()['id']}", headers=inst_headers).status_code == 200
    assert client.get(f"/api/v1/vehicles/{second_vehicle.json()['id']}", headers=inst_headers).status_code == 404
    issue = client.post(
        "/api/v1/maintenance/issues",
        headers=inst_headers,
        json={
            "vehicle_id": first_vehicle.json()["id"],
            "description": "Clutch slipping during hill starts.",
        },
    )
    assert issue.status_code == 201, issue.text
    assert client.get("/api/v1/maintenance", headers=owner_a).json()["total"] == 1
    assert client.get(
        f"/api/v1/vehicles/{first_vehicle.json()['id']}",
        headers=owner_a,
    ).json()["status"] == "maintenance"
    reassign = client.patch(
        f"/api/v1/instructors/{instructor['id']}",
        headers=owner_a,
        json={"assigned_vehicle_id": second_vehicle.json()["id"]},
    )
    assert reassign.status_code == 200, reassign.text
    assert client.get("/api/v1/vehicles", headers=inst_headers).json()["items"][0]["id"] == second_vehicle.json()["id"]
    assert client.get(f"/api/v1/vehicles/{first_vehicle.json()['id']}", headers=inst_headers).status_code == 404

    # 5. Deactivating instructor login immediately revokes access
    deact = client.patch(
        f"/api/v1/instructors/{instructor['id']}/account",
        json={"is_active": False},
        headers=owner_a,
    )
    assert deact.status_code == 200
    assert deact.json()["is_active"] is False
    assert deact.json()["login_active"] is False
    assert client.get("/api/v1/students", headers=inst_headers).status_code == 403

