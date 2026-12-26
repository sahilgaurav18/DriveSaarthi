"""Tests for security response headers and authenticated password change."""

from __future__ import annotations

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.base import UserRole
from app.models.school import School
from tests.conftest import create_user_and_membership


def test_security_headers_are_attached(client: TestClient) -> None:
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.headers.get("x-content-type-options") == "nosniff"
    assert resp.headers.get("x-frame-options") == "DENY"
    assert resp.headers.get("referrer-policy") == "strict-origin-when-cross-origin"
    assert "camera=()" in resp.headers.get("permissions-policy", "")


def test_change_password_verifies_current_password_and_updates(
    client: TestClient,
    db_session: Session,
    token_factory,
) -> None:
    school = School(name="Sec Test School", slug="sec-test-school", city="Pune", country="India")
    db_session.add(school)
    db_session.commit()
    user, _ = create_user_and_membership(
        db_session,
        email="owner.sec@school.in",
        full_name="Security Owner",
        school=school,
        role=UserRole.SCHOOL_OWNER,
    )
    token = token_factory(user.auth_user_id, email=user.email)
    headers = {"Authorization": f"Bearer {token}", "X-School-Id": str(school.id)}

    # Unauthenticated request rejected
    assert client.post(
        "/api/v1/auth/change-password",
        json={"current_password": "OldPassword1", "new_password": "NewPassword2"},
    ).status_code == 401

    # Same password rejected
    same_resp = client.post(
        "/api/v1/auth/change-password",
        headers=headers,
        json={"current_password": "SamePassword1", "new_password": "SamePassword1"},
    )
    assert same_resp.status_code == 400

    # Wrong current password rejected (mock transport rejects "WrongPass!")
    bad_resp = client.post(
        "/api/v1/auth/change-password",
        headers=headers,
        json={"current_password": "WrongPass!", "new_password": "NewPassword2"},
    )
    assert bad_resp.status_code == 401

    # Valid password change succeeds
    ok_resp = client.post(
        "/api/v1/auth/change-password",
        headers=headers,
        json={"current_password": "CurrentPassword1", "new_password": "NewPassword2!"},
    )
    assert ok_resp.status_code == 200
    assert "updated" in ok_resp.json()["message"].lower()

