"""Authentication and user profile schemas."""

from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field

from app.models.base import UserRole
from app.schemas.common import ORMModel


class RegisterRequest(BaseModel):
    """Public user registration payload (role & school_id intentionally excluded)."""

    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=2, max_length=200)
    phone: str | None = Field(default=None, max_length=30)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class RefreshTokenRequest(BaseModel):
    refresh_token: str = Field(min_length=1)


class UserProfileUpdate(BaseModel):
    """Self-editable profile fields only (never role, is_active, or is_super_admin)."""

    full_name: str | None = Field(default=None, min_length=2, max_length=200)
    phone: str | None = Field(default=None, max_length=30)
    avatar_url: str | None = Field(default=None, max_length=500)


class SchoolMembershipSummary(ORMModel):
    id: UUID
    school_id: UUID
    school_name: str
    school_slug: str
    role: UserRole
    is_active: bool
    joined_at: datetime


class UserRead(ORMModel):
    id: UUID
    auth_user_id: UUID
    email: EmailStr
    full_name: str
    phone: str | None = None
    avatar_url: str | None = None
    is_active: bool
    is_super_admin: bool
    last_login_at: datetime | None = None
    created_at: datetime


class CurrentUserResponse(BaseModel):
    user: UserRead
    memberships: list[SchoolMembershipSummary]


class AuthTokenResponse(BaseModel):
    access_token: str | None = None
    refresh_token: str | None = None
    token_type: str = "bearer"
    expires_in: int | None = None
    user: UserRead
    memberships: list[SchoolMembershipSummary] = Field(default_factory=list)
    email_confirmation_required: bool = False
