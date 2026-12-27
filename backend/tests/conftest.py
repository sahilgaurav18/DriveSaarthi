"""Shared pytest fixtures: isolated SQLite DB, real RSA JWT signing, mocked Supabase APIs."""

from __future__ import annotations

import os
import sys
import uuid
from collections.abc import Callable, Generator
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from app.core.config import Settings, get_settings
from app.core.database import db_manager, get_db
from app.core.security import SupabaseJWTVerifier, get_jwt_verifier
from app.main import create_app
from app.models import Base
from app.models.base import UserRole
from app.models.school import School, SchoolMember
from app.models.user import User
from app.services.storage import SupabaseStorageService, get_storage_service
from app.services.supabase_auth import SupabaseAuthService, get_supabase_auth_service

TEST_ISSUER = "https://test-project.supabase.co/auth/v1"
TEST_AUDIENCE = "authenticated"
TEST_KID = "test-rsa-key-1"


@dataclass
class FakeSigningKey:
    key: Any


class FakeJWKSClient:
    """In-memory JWKS client returning the test RSA public key."""

    def __init__(self, public_key: Any) -> None:
        self._public_key = public_key

    def get_signing_key_from_jwt(self, _token: str) -> FakeSigningKey:
        return FakeSigningKey(key=self._public_key)


@pytest.fixture(scope="session")
def rsa_keypair() -> tuple[Any, Any]:
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    return private_key, private_key.public_key()


@pytest.fixture(scope="session")
def test_settings() -> Settings:
    return Settings(
        DATABASE_URL="sqlite:///:memory:",
        SUPABASE_URL="https://test-project.supabase.co",
        SUPABASE_ANON_KEY="test-anon-key",
        SUPABASE_SERVICE_ROLE_KEY="test-service-role-key",
        SUPABASE_JWT_ISSUER=TEST_ISSUER,
        SUPABASE_JWKS_URL=f"{TEST_ISSUER}/.well-known/jwks.json",
        SUPABASE_JWT_AUDIENCE=TEST_AUDIENCE,
        SUPABASE_STORAGE_BUCKET="drivesaarthi-test",
        ENVIRONMENT="test",
    )


@pytest.fixture()
def token_factory(rsa_keypair: tuple[Any, Any]) -> Callable[..., str]:
    private_key, _ = rsa_keypair

    def _mint(
        sub: uuid.UUID,
        *,
        email: str = "user@example.com",
        issuer: str = TEST_ISSUER,
        audience: str = TEST_AUDIENCE,
        expires_delta: timedelta = timedelta(hours=1),
        extra_claims: dict[str, Any] | None = None,
    ) -> str:
        now = datetime.now(timezone.utc)
        payload: dict[str, Any] = {
            "sub": str(sub),
            "email": email,
            "role": "authenticated",
            "aud": audience,
            "iss": issuer,
            "iat": int(now.timestamp()),
            "exp": int((now + expires_delta).timestamp()),
        }
        if extra_claims:
            payload.update(extra_claims)
        return jwt.encode(
            payload,
            private_key,
            algorithm="RS256",
            headers={"kid": TEST_KID},
        )

    return _mint


@pytest.fixture()
def db_session(tmp_path) -> Generator[Session, None, None]:
    db_file = tmp_path / "test_drivesaarthi.sqlite3"
    engine = create_engine(
        f"sqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False},
        future=True,
    )
    Base.metadata.create_all(bind=engine)
    db_manager.configure(engine)
    testing_session = sessionmaker(
        bind=engine,
        autoflush=False,
        autocommit=False,
        expire_on_commit=False,
    )
    session = testing_session()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()
        db_manager.dispose()


@pytest.fixture()
def mock_auth_transport(token_factory: Callable[..., str]) -> httpx.MockTransport:
    registered_auth_emails: dict[str, str] = {}

    def _handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/auth/v1/signup"):
            import json

            body = json.loads(request.content.decode())
            uid = uuid.uuid5(uuid.NAMESPACE_DNS, body["email"])
            registered_auth_emails[str(uid)] = body["email"]
            token = token_factory(uid, email=body["email"])
            return httpx.Response(
                200,
                json={
                    "access_token": token,
                    "refresh_token": f"refresh-{uid}",
                    "expires_in": 3600,
                    "user": {
                        "id": str(uid),
                        "email": body["email"],
                        "user_metadata": body.get("data", {}),
                        "email_confirmed_at": None,
                    },
                },
            )
        if request.url.path.endswith("/auth/v1/token"):
            import json

            body = json.loads(request.content.decode())
            if body.get("password") == "WrongPass!":
                return httpx.Response(400, json={"error_description": "Invalid login credentials"})
            uid = uuid.uuid5(uuid.NAMESPACE_DNS, body.get("email", "fallback@example.com"))
            token = token_factory(uid, email=body.get("email", "fallback@example.com"))
            return httpx.Response(
                200,
                json={
                    "access_token": token,
                    "refresh_token": f"refresh-{uid}",
                    "expires_in": 3600,
                    "user": {
                        "id": str(uid),
                        "email": body.get("email", "fallback@example.com"),
                        "user_metadata": {"full_name": "Supabase Login User"},
                        "email_confirmed_at": (
                            None
                            if body.get("password") == "UnverifiedPass!"
                            else "2026-12-27T00:00:00Z"
                        ),
                    },
                },
            )
        if request.url.path.endswith("/auth/v1/logout"):
            return httpx.Response(204)
        if request.url.path.endswith("/auth/v1/recover"):
            return httpx.Response(200, json={})
        if request.url.path.endswith("/auth/v1/resend"):
            return httpx.Response(200, json={})
        if "/auth/v1/admin/users/" in request.url.path and request.method == "GET":
            user_id = request.url.path.rsplit("/", 1)[-1]
            return httpx.Response(
                200,
                json={
                    "id": user_id,
                    "email": registered_auth_emails.get(user_id, "aditi@registered.in"),
                    "email_confirmed_at": "2026-12-27T00:00:00Z",
                },
            )
        if request.url.path.endswith("/auth/v1/user"):
            auth_hdr = request.headers.get("authorization", "")
            if "expired" in auth_hdr or "invalid" in auth_hdr:
                return httpx.Response(401, json={"message": "Invalid token"})
            return httpx.Response(200, json={"id": str(uuid.uuid4()), "email": "recovered@school.in"})
        if request.url.path.endswith("/auth/v1/admin/users") and request.method == "POST":
            import json

            body = json.loads(request.content.decode())
            uid = uuid.uuid5(uuid.NAMESPACE_DNS, body["email"])
            return httpx.Response(
                200,
                json={
                    "id": str(uid),
                    "email": body["email"],
                    "user_metadata": body.get("user_metadata", {}),
                },
            )
        if "/auth/v1/admin/users/" in request.url.path and request.method == "PUT":
            uid = request.url.path.rsplit("/", 1)[-1]
            return httpx.Response(200, json={"id": uid})
        if "/auth/v1/admin/users/" in request.url.path and request.method == "DELETE":
            return httpx.Response(200, json={})
        return httpx.Response(404, json={"message": "Not mocked"})

    return httpx.MockTransport(_handler)


@pytest.fixture()
def mock_storage_transport() -> httpx.MockTransport:
    def _handler(request: httpx.Request) -> httpx.Response:
        if request.method == "POST" and "/storage/v1/object/sign/" in request.url.path:
            obj_part = request.url.path.split("/storage/v1/object/sign/", 1)[1]
            return httpx.Response(
                200,
                json={"signedURL": f"/object/sign/{obj_part}?token=signed-demo-token"},
            )
        if request.method == "POST" and "/storage/v1/object/" in request.url.path:
            return httpx.Response(200, json={"Key": request.url.path})
        if request.method == "DELETE" and "/storage/v1/object/" in request.url.path:
            return httpx.Response(200, json={"message": "Deleted"})
        return httpx.Response(404)

    return httpx.MockTransport(_handler)


@pytest.fixture()
def client(
    db_session: Session,
    rsa_keypair: tuple[Any, Any],
    test_settings: Settings,
    mock_auth_transport: httpx.MockTransport,
    mock_storage_transport: httpx.MockTransport,
) -> Generator[TestClient, None, None]:
    _, public_key = rsa_keypair
    get_settings.cache_clear()
    app = create_app()

    def _override_get_db() -> Generator[Session, None, None]:
        yield db_session

    def _override_jwt_verifier() -> SupabaseJWTVerifier:
        return SupabaseJWTVerifier(
            settings=test_settings,
            jwks_client=FakeJWKSClient(public_key),
        )

    def _override_auth_service() -> SupabaseAuthService:
        return SupabaseAuthService(settings=test_settings, transport=mock_auth_transport)

    def _override_storage_service() -> SupabaseStorageService:
        return SupabaseStorageService(settings=test_settings, transport=mock_storage_transport)

    app.dependency_overrides[get_db] = _override_get_db
    app.dependency_overrides[get_jwt_verifier] = _override_jwt_verifier
    app.dependency_overrides[get_supabase_auth_service] = _override_auth_service
    app.dependency_overrides[get_storage_service] = _override_storage_service

    with TestClient(app) as test_client:
        yield test_client

    app.dependency_overrides.clear()


def create_user_and_membership(
    db: Session,
    *,
    email: str,
    full_name: str,
    school: School | None = None,
    role: UserRole = UserRole.SCHOOL_OWNER,
    is_super_admin: bool = False,
) -> tuple[User, SchoolMember | None]:
    user = User(
        auth_user_id=uuid.uuid4(),
        email=email,
        full_name=full_name,
        is_active=True,
        is_super_admin=is_super_admin,
    )
    db.add(user)
    db.flush()
    membership = None
    if school is not None:
        membership = SchoolMember(
            school_id=school.id,
            user_id=user.id,
            role=role.value,
            is_active=True,
        )
        db.add(membership)
    db.commit()
    db.refresh(user)
    return user, membership
