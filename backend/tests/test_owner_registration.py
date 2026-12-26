"""Tests for atomic Owner self-registration, privilege-escalation defense, tenant isolation, and password recovery."""

from __future__ import annotations

import json
import uuid

import httpx
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.models.base import UserRole
from app.models.school import School, SchoolMember
from app.models.user import User
from app.services.supabase_auth import SupabaseAuthService, get_supabase_auth_service


def test_owner_self_registration_creates_atomic_records_and_isolates_tenant(
    client: TestClient,
    db_session: Session,
    token_factory,
) -> None:
    # Seed a separate school owned by another owner to verify strict tenant isolation.
    other_school = School(
        name="Other Driving Academy",
        slug="other-driving-academy",
        city="Mumbai",
        country="India",
    )
    other_owner = User(
        auth_user_id=uuid.uuid4(),
        email="other-owner@academy.in",
        full_name="Other Owner",
        is_active=True,
        is_super_admin=False,
    )
    db_session.add_all([other_school, other_owner])
    db_session.flush()
    db_session.add(
        SchoolMember(
            school_id=other_school.id,
            user_id=other_owner.id,
            role=UserRole.SCHOOL_OWNER.value,
            is_active=True,
        )
    )
    db_session.commit()

    # Attempt privilege escalation fields in the public payload — they MUST be ignored.
    payload = {
        "owner_name": "Vikram Deshpande",
        "school_name": "Apex Motor Training School",
        "email": "vikram@apexmotor.in",
        "phone": "9822112233",
        "address": "14 FC Road, Shivajinagar, Pune",
        "city": "Pune",
        "password": "StrongPassword123!",
        "role": "super_admin",
        "is_super_admin": True,
        "school_id": str(other_school.id),
    }
    resp = client.post("/api/v1/auth/register-owner", json=payload)
    assert resp.status_code == 201, resp.text
    body = resp.json()

    assert body["access_token"]
    assert body["email_confirmation_required"] is False
    assert body["user"]["email"] == "vikram@apexmotor.in"
    assert body["user"]["full_name"] == "Vikram Deshpande"
    assert body["user"]["is_super_admin"] is False
    assert len(body["memberships"]) == 1

    membership_data = body["memberships"][0]
    assert membership_data["role"] == "school_owner"
    assert membership_data["school_name"] == "Apex Motor Training School"
    new_school_id = membership_data["school_id"]
    assert new_school_id != str(other_school.id)

    # Verify DB persistence (including address).
    user = db_session.execute(
        select(User).where(User.email == "vikram@apexmotor.in")
    ).scalar_one()
    assert user.is_super_admin is False
    assert user.phone == "9822112233"

    school = db_session.get(School, uuid.UUID(new_school_id))
    assert school is not None
    assert school.name == "Apex Motor Training School"
    assert school.address == "14 FC Road, Shivajinagar, Pune"
    assert school.city == "Pune"
    assert school.email == "vikram@apexmotor.in"

    member = db_session.execute(
        select(SchoolMember).where(
            SchoolMember.school_id == school.id,
            SchoolMember.user_id == user.id,
        )
    ).scalar_one()
    assert member.role == UserRole.SCHOOL_OWNER.value
    assert member.is_active is True

    # Verify owner can read ONLY their own school and gets 403 for another school.
    owner_headers = {
        "Authorization": f"Bearer {body['access_token']}",
        "X-School-Id": new_school_id,
    }
    own_school_resp = client.get("/api/v1/schools/current", headers=owner_headers)
    assert own_school_resp.status_code == 200, own_school_resp.text
    assert own_school_resp.json()["address"] == "14 FC Road, Shivajinagar, Pune"

    cross_tenant_resp = client.get(
        "/api/v1/schools/current",
        headers={
            "Authorization": f"Bearer {body['access_token']}",
            "X-School-Id": str(other_school.id),
        },
    )
    assert cross_tenant_resp.status_code == 403

    # Duplicate email registration is rejected with 409.
    dup_resp = client.post("/api/v1/auth/register-owner", json=payload)
    assert dup_resp.status_code == 409

    # Newly created owner cannot call super-admin endpoints.
    sa_resp = client.get(
        "/api/v1/schools",
        headers={"Authorization": f"Bearer {body['access_token']}"},
    )
    assert sa_resp.status_code == 403


def test_owner_self_registration_handles_email_confirmation_required(
    client: TestClient,
    db_session: Session,
    test_settings: Settings,
) -> None:
    def _confirm_required_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/auth/v1/signup"):
            body = json.loads(request.content.decode())
            uid = uuid.uuid4()
            # Supabase returns user with no access_token when email confirm is enabled.
            return httpx.Response(
                200,
                json={
                    "id": str(uid),
                    "email": body["email"],
                    "identities": [{"id": str(uuid.uuid4())}],
                    "user_metadata": body.get("data", {}),
                },
            )
        return httpx.Response(404)

    app = client.app
    original = app.dependency_overrides[get_supabase_auth_service]
    app.dependency_overrides[get_supabase_auth_service] = lambda: SupabaseAuthService(
        settings=test_settings,
        transport=httpx.MockTransport(_confirm_required_handler),
    )
    try:
        resp = client.post(
            "/api/v1/auth/register-owner",
            json={
                "owner_name": "Meera Joshi",
                "school_name": "SafeDrive Academy",
                "email": "meera@safedrive.in",
                "phone": "9811223344",
                "address": "22 Baner Road, Pune",
                "password": "StrongPassword123!",
            },
        )
    finally:
        app.dependency_overrides[get_supabase_auth_service] = original

    assert resp.status_code == 201, resp.text
    data = resp.json()
    assert data["email_confirmation_required"] is True
    assert data["access_token"] is None
    assert len(data["memberships"]) == 1
    assert data["memberships"][0]["role"] == "school_owner"

    school = db_session.execute(
        select(School).where(School.email == "meera@safedrive.in")
    ).scalar_one()
    assert school.address == "22 Baner Road, Pune"


def test_forgot_password_returns_generic_message(client: TestClient) -> None:
    resp = client.post(
        "/api/v1/auth/forgot-password",
        json={
            "email": "nonexistent@example.com",
            "redirect_to": "http://localhost:3001/auth/reset-password",
        },
    )
    assert resp.status_code == 200, resp.text
    assert "if an account exists" in resp.json()["message"].lower()


def test_owner_self_registration_validates_required_address(client: TestClient) -> None:
    resp = client.post(
        "/api/v1/auth/register-owner",
        json={
            "owner_name": "No Address Owner",
            "school_name": "Test School",
            "email": "noaddr@school.in",
            "phone": "9800112233",
            "address": "a",
            "password": "StrongPassword123!",
        },
    )
    assert resp.status_code == 422


def test_owner_self_registration_rolls_back_auth_user_on_db_error(
    client: TestClient,
    db_session: Session,
    test_settings: Settings,
) -> None:
    deleted_uids: list[str] = []
    created_uid = uuid.uuid4()

    def _handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/auth/v1/signup"):
            body = json.loads(request.content.decode())
            return httpx.Response(
                200,
                json={
                    "access_token": "tok",
                    "refresh_token": "ref",
                    "expires_in": 3600,
                    "user": {
                        "id": str(created_uid),
                        "email": body["email"],
                        "identities": [{"id": str(uuid.uuid4())}],
                        "user_metadata": body.get("data", {}),
                    },
                },
            )
        if "/auth/v1/admin/users/" in request.url.path and request.method == "DELETE":
            deleted_uids.append(request.url.path.rsplit("/", 1)[-1])
            return httpx.Response(200, json={})
        return httpx.Response(404)

    # Pre-insert a user with the same auth_user_id (different email) to trigger IntegrityError on commit.
    db_session.add(
        User(
            auth_user_id=created_uid,
            email="collision@other.in",
            full_name="Collision User",
            is_active=True,
            is_super_admin=False,
        )
    )
    db_session.commit()

    app = client.app
    original = app.dependency_overrides[get_supabase_auth_service]
    app.dependency_overrides[get_supabase_auth_service] = lambda: SupabaseAuthService(
        settings=test_settings,
        transport=httpx.MockTransport(_handler),
    )
    try:
        resp = client.post(
            "/api/v1/auth/register-owner",
            json={
                "owner_name": "Rollback Owner",
                "school_name": "Rollback School",
                "email": "rollback@school.in",
                "phone": "9899887766",
                "address": "99 Karve Road, Pune",
                "password": "StrongPassword123!",
            },
        )
    finally:
        app.dependency_overrides[get_supabase_auth_service] = original

    assert resp.status_code == 409
    assert str(created_uid) in deleted_uids
    assert (
        db_session.execute(
            select(School).where(School.email == "rollback@school.in")
        ).scalar_one_or_none()
        is None
    )

