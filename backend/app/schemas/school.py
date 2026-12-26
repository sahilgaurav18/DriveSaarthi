"""Driving school and school membership schemas."""

from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field

from app.models.base import SubscriptionStatus, UserRole
from app.schemas.common import ORMModel, TimestampedRead


class SchoolCreate(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    slug: str | None = Field(
        default=None,
        min_length=2,
        max_length=120,
        pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$",
    )
    registration_number: str | None = Field(default=None, max_length=100)
    rto_code: str | None = Field(default=None, max_length=40)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=30)
    address: str | None = None
    city: str | None = Field(default=None, max_length=120)
    state: str | None = Field(default=None, max_length=120)
    pincode: str | None = Field(default=None, max_length=20)
    country: str = Field(default="India", max_length=80)


class SchoolUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=200)
    registration_number: str | None = Field(default=None, max_length=100)
    rto_code: str | None = Field(default=None, max_length=40)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=30)
    address: str | None = None
    city: str | None = Field(default=None, max_length=120)
    state: str | None = Field(default=None, max_length=120)
    pincode: str | None = Field(default=None, max_length=20)
    country: str | None = Field(default=None, max_length=80)
    is_active: bool | None = None


class SchoolAdminUpdate(BaseModel):
    subscription_plan: str | None = Field(default=None, max_length=50)
    subscription_status: SubscriptionStatus | None = None
    is_active: bool | None = None


class SchoolRead(TimestampedRead):
    name: str
    slug: str
    registration_number: str | None = None
    rto_code: str | None = None
    email: str | None = None
    phone: str | None = None
    address: str | None = None
    city: str | None = None
    state: str | None = None
    pincode: str | None = None
    country: str
    subscription_plan: str
    subscription_status: SubscriptionStatus
    is_active: bool


class SchoolMemberCreate(BaseModel):
    user_email: EmailStr
    role: UserRole = UserRole.STAFF


class SchoolMemberUpdate(BaseModel):
    role: UserRole | None = None
    is_active: bool | None = None


class SchoolMemberRead(ORMModel):
    id: UUID
    school_id: UUID
    user_id: UUID
    user_email: str | None = None
    user_full_name: str | None = None
    role: UserRole
    is_active: bool
    joined_at: datetime
