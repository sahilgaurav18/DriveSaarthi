"""Tests for Supabase JWT verification, auth endpoints, RBAC, and tenant isolation."""

from __future__ import annotations

import uuid
from datetime import timedelta

import jwt
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.base import StudentStatus, UserRole
from app.models.school import School
from app.models.student import Student
from app.models.user import User
from tests.conftest import create_user_and_membership


def test_health_endpoints(client: TestClient) -> None:
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"

    db_res = client.get("/health/db")
    assert db_res.status_code == 200
    assert db_res.json()["database"] == "ok"


def test_register_login_me_and_logout_flow(client: TestClient) -> None:
    # Public signup ignores any injected role/is_super_admin fields.
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": "owner@apexdrive.in",
            "password": "StrongPassword123!",
            "full_name": "Aarav Sharma",
            "phone": "+919876543210",
            "role": "super_admin",
            "is_super_admin": True,
        },
    )
    assert reg.status_code == 201
    data = reg.json()
    assert data["access_token"]
    assert data["user"]["is_super_admin"] is False

    headers = {"Authorization": f"Bearer {data['access_token']}"}
    me = client.get("/api/v1/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["user"]["email"] == "owner@apexdrive.in"

    upd = client.patch("/api/v1/auth/me", json={"full_name": "Aarav K. Sharma"}, headers=headers)
    assert upd.status_code == 200
    assert upd.json()["full_name"] == "Aarav K. Sharma"

    bad_login = client.post(
        "/api/v1/auth/login",
        json={"email": "owner@apexdrive.in", "password": "WrongPass!"},
    )
    assert bad_login.status_code == 401

    logout = client.post("/api/v1/auth/logout", headers=headers)
    assert logout.status_code == 200


def test_student_signup_links_only_verified_email_to_one_approved_admission(
    client: TestClient,
    db_session: Session,
    token_factory,
) -> None:
    school = School(name="Student Portal School", slug="student-portal-school")
    db_session.add(school)
    db_session.commit()
    owner, _ = create_user_and_membership(
        db_session,
        email="owner@student-portal.in",
        full_name="School Owner",
        school=school,
    )
    owner_headers = {
        "Authorization": f"Bearer {token_factory(owner.auth_user_id)}",
        "X-School-Id": str(school.id),
    }
    student_record = Student(
        school_id=school.id,
        admission_number="ST-001",
        full_name="Aarohi Shah",
        email="aarohi@student-portal.in",
        phone="9876543210",
        status=StudentStatus.ACTIVE.value,
    )
    db_session.add(student_record)
    db_session.commit()

    signup = client.post(
        "/api/v1/auth/register-student",
        json={
            "full_name": "Aarohi Shah",
            "email": "aarohi@student-portal.in",
            "phone": "9876543210",
            "password": "StudentPassword123",
            "terms_accepted": True,
        },
    )
    assert signup.status_code == 201, signup.text
    assert signup.json()["memberships"] == []
    assert signup.json()["access_token"] is None
    assert signup.json()["email_confirmation_required"] is True
    db_session.refresh(student_record)
    assert student_record.user_id is None

    unverified = client.post(
        "/api/v1/auth/login",
        json={"email": "aarohi@student-portal.in", "password": "UnverifiedPass!"},
    )
    assert unverified.status_code == 403
    db_session.refresh(student_record)
    assert student_record.user_id is None

    login = client.post(
        "/api/v1/auth/login",
        json={"email": "aarohi@student-portal.in", "password": "StudentPassword123"},
    )
    assert login.status_code == 200, login.text
    assert [membership["role"] for membership in login.json()["memberships"]] == ["student"]
    assert login.json()["memberships"][0]["school_id"] == str(school.id)

    db_session.refresh(student_record)
    assert str(student_record.user_id) == login.json()["user"]["id"]
    assert client.get(
        "/api/v1/students/me",
        headers={
            "Authorization": f"Bearer {login.json()['access_token']}",
            "X-School-Id": str(school.id),
        },
    ).json()["id"] == str(student_record.id)
    assert client.get("/api/v1/students", headers=owner_headers).json()["total"] == 1


def test_pending_student_can_review_admission_without_portal_services(
    client: TestClient,
    db_session: Session,
) -> None:
    school = School(name="Pending Student School", slug="pending-student-school")
    db_session.add(school)
    db_session.commit()
    student_record = Student(
        school_id=school.id,
        admission_number="ST-PENDING",
        full_name="Pending Student",
        email="pending@student-portal.in",
        phone="9876543211",
        status=StudentStatus.INQUIRY.value,
        admission_status="admission_processing",
    )
    db_session.add(student_record)
    db_session.commit()
    user = User(
        auth_user_id=uuid.uuid5(uuid.NAMESPACE_DNS, "pending@student-portal.in"),
        email="pending@student-portal.in",
        full_name="Pending Student",
        phone="9876543211",
        registration_role=UserRole.STUDENT.value,
    )
    db_session.add(user)
    db_session.commit()

    login = client.post(
        "/api/v1/auth/login",
        json={"email": "pending@student-portal.in", "password": "StudentPassword123"},
    )
    assert login.status_code == 200, login.text
    assert login.json()["memberships"][0]["is_active"] is False
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    assert client.get("/api/v1/students/me", headers=headers).status_code == 403
    admissions = client.get("/api/v1/students/my-admissions", headers=headers)
    assert admissions.status_code == 200
    assert admissions.json()[0]["admission_status"] == "admission_processing"
    db_session.refresh(student_record)
    assert student_record.user_id is not None


def test_jwt_validation_rejects_invalid_tokens(
    client: TestClient,
    db_session: Session,
    token_factory,
) -> None:
    user, _ = create_user_and_membership(
        db_session,
        email="jwtcheck@example.com",
        full_name="JWT Check",
    )

    # Missing token
    assert client.get("/api/v1/auth/me").status_code == 401

    # Expired token
    expired = token_factory(user.auth_user_id, expires_delta=timedelta(minutes=-5))
    assert (
        client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {expired}"}).status_code
        == 401
    )

    # Wrong issuer
    bad_iss = token_factory(user.auth_user_id, issuer="https://evil.example.com/auth/v1")
    assert (
        client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {bad_iss}"}).status_code
        == 401
    )

    # Wrong audience
    bad_aud = token_factory(user.auth_user_id, audience="wrong-audience")
    assert (
        client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {bad_aud}"}).status_code
        == 401
    )

    # Unsupported algorithm ("none")
    none_tok = jwt.encode({"sub": str(user.auth_user_id)}, key="", algorithm="none")
    assert (
        client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {none_tok}"}).status_code
        == 401
    )

    # Valid token passes even if attacker puts role in user_metadata
    tampered_meta = token_factory(
        user.auth_user_id,
        extra_claims={"user_metadata": {"role": "super_admin", "school_id": str(uuid.uuid4())}},
    )
    res = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {tampered_meta}"})
    assert res.status_code == 200
    assert res.json()["user"]["is_super_admin"] is False
    # Calling super-admin endpoint MUST be rejected!
    assert (
        client.get("/api/v1/schools", headers={"Authorization": f"Bearer {tampered_meta}"}).status_code
        == 403
    )


def test_multi_tenant_isolation_and_rbac(
    client: TestClient,
    db_session: Session,
    token_factory,
) -> None:
    school_a = School(name="Alpha Driving School", slug="alpha-driving")
    school_b = School(name="Beta Driving School", slug="beta-driving")
    db_session.add_all([school_a, school_b])
    db_session.commit()

    owner_a, _ = create_user_and_membership(
        db_session,
        email="owner-a@example.com",
        full_name="Owner A",
        school=school_a,
        role=UserRole.SCHOOL_OWNER,
    )
    owner_b, _ = create_user_and_membership(
        db_session,
        email="owner-b@example.com",
        full_name="Owner B",
        school=school_b,
        role=UserRole.SCHOOL_OWNER,
    )
    staff_a, _ = create_user_and_membership(
        db_session,
        email="staff-a@example.com",
        full_name="Staff A",
        school=school_a,
        role=UserRole.STAFF,
    )
    student_a, _ = create_user_and_membership(
        db_session,
        email="student-a@example.com",
        full_name="Student A",
        school=school_a,
        role=UserRole.STUDENT,
    )
    super_admin, _ = create_user_and_membership(
        db_session,
        email="admin@drivesaarthi.com",
        full_name="Platform Admin",
        is_super_admin=True,
    )

    h_owner_a = {"Authorization": f"Bearer {token_factory(owner_a.auth_user_id)}"}
    h_owner_b = {"Authorization": f"Bearer {token_factory(owner_b.auth_user_id)}"}
    h_staff_a = {"Authorization": f"Bearer {token_factory(staff_a.auth_user_id)}"}
    h_student_a = {"Authorization": f"Bearer {token_factory(student_a.auth_user_id)}"}
    h_admin = {"Authorization": f"Bearer {token_factory(super_admin.auth_user_id)}"}

    # Owner A creates a course in School A
    c_res = client.post(
        "/api/v1/courses",
        headers=h_owner_a,
        json={"name": "LMV Basic", "code": "LMV-1", "base_fee": "5000.00"},
    )
    assert c_res.status_code == 201
    course_a_id = c_res.json()["id"]

    # Owner B CANNOT spoof X-School-Id to access School A
    spoof_headers = {**h_owner_b, "X-School-Id": str(school_a.id)}
    assert client.get(f"/api/v1/courses/{course_a_id}", headers=spoof_headers).status_code == 403
    # Owner B querying own school cannot see School A's course
    assert client.get(f"/api/v1/courses/{course_a_id}", headers=h_owner_b).status_code == 404
    assert client.get("/api/v1/courses", headers=h_owner_b).json()["total"] == 0

    # Student CANNOT create courses or view revenue reports
    assert (
        client.post(
            "/api/v1/courses",
            headers=h_student_a,
            json={"name": "Hack", "code": "HACK", "base_fee": "1.00"},
        ).status_code
        == 403
    )
    assert client.get("/api/v1/reports/dashboard", headers=h_student_a).status_code == 403

    # Staff CAN read dashboard KPIs, CANNOT read owner-only revenue report or manage members
    assert client.get("/api/v1/reports/dashboard", headers=h_staff_a).status_code == 200
    assert client.get("/api/v1/reports/revenue", headers=h_staff_a).status_code == 403
    assert client.get("/api/v1/schools/members", headers=h_staff_a).status_code == 403

    # Owner CAN read revenue report and manage school members
    assert client.get("/api/v1/reports/revenue", headers=h_owner_a).status_code == 200
    assert len(client.get("/api/v1/schools/members", headers=h_owner_a).json()) == 3

    # Super Admin lists all schools and can inspect any school with X-School-Id
    all_schools = client.get("/api/v1/schools", headers=h_admin)
    assert all_schools.status_code == 200
    assert all_schools.json()["total"] == 2
    assert (
        client.get(
            "/api/v1/courses",
            headers={**h_admin, "X-School-Id": str(school_a.id)},
        ).json()["total"]
        == 1
    )
