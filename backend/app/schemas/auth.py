"""Authentication and user profile schemas."""

from __future__ import annotations

from datetime import datetime
from uuid import UUID

import re

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.models.base import UserRole
from app.schemas.common import ORMModel


class RegisterRequest(BaseModel):
    """Public user registration payload (role & school_id intentionally excluded)."""

    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=2, max_length=200)
    phone: str | None = Field(default=None, max_length=30)


class OwnerRegisterRequest(BaseModel):
    """Public Driving School Owner self-registration payload.

    Security: `role`, `is_super_admin`, and `school_id` are intentionally excluded;
    the backend always assigns `school_owner` on the newly created school only.
    """

    owner_name: str = Field(min_length=2, max_length=200)
    school_name: str = Field(min_length=2, max_length=200)
    email: EmailStr
    phone: str = Field(min_length=7, max_length=30)
    address: str = Field(min_length=5, max_length=500)
    city: str | None = Field(default=None, max_length=120)
    password: str = Field(min_length=8, max_length=128)


class ForgotPasswordRequest(BaseModel):
    """Password recovery request payload."""

    email: EmailStr
    redirect_to: str | None = Field(default=None, max_length=500)


class ChangePasswordRequest(BaseModel):
    """Authenticated password change payload."""

    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class ResetPasswordRequest(BaseModel):
    """Complete password recovery using Supabase's short-lived recovery token."""

    recovery_token: str = Field(min_length=10, max_length=4096)
    new_password: str = Field(min_length=8, max_length=128)


class StudentActivateRequest(BaseModel):
    """Activate an existing student profile using a single-use invitation token."""

    token: str = Field(min_length=16, max_length=256)
    password: str = Field(min_length=8, max_length=128)


class StudentInvitationValidateRequest(BaseModel):
    token: str = Field(min_length=16, max_length=256)


class StudentRegisterRequest(BaseModel):
    """Public student self-registration (does not grant a school membership)."""

    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=2, max_length=200)
    phone: str = Field(min_length=7, max_length=30)
    terms_accepted: bool

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: str) -> str:
        if re.fullmatch(r"\+?[0-9][0-9\-\s]{6,28}[0-9]", value.strip()) is None:
            raise ValueError("Enter a valid mobile number.")
        return value.strip()

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        if len(value) < 8 or not re.search(r"[A-Za-z]", value) or not re.search(r"\d", value):
            raise ValueError("Password must be at least 8 characters and include letters and numbers.")
        return value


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
    registration_role: UserRole | None = None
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
