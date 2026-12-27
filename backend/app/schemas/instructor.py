"""Instructor schemas."""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Any
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field

from app.schemas.common import TimestampedRead


class InstructorCreate(BaseModel):
    assigned_vehicle_id: UUID | None = None
    user_id: UUID | None = None
    employee_code: str | None = Field(default=None, min_length=2, max_length=50)
    full_name: str = Field(min_length=2, max_length=200)
    email: EmailStr | None = None
    phone: str = Field(min_length=7, max_length=30)
    gender: str | None = Field(default=None, pattern=r"^(female|male|non_binary|unspecified)$")
    licence_number: str | None = Field(default=None, min_length=3, max_length=80)
    licence_expiry: date | None = None
    specializations: list[str] | None = None
    hourly_rate: Decimal = Field(default=Decimal("0.00"), ge=Decimal("0"))
    max_daily_lessons: int = Field(default=8, gt=0, le=24)
    working_hours: dict[str, Any] | None = None
    is_active: bool = True
    # Optional Owner-only login account provisioning (never persisted as plaintext)
    create_login: bool = False
    login_email: EmailStr | None = None
    temp_password: str | None = Field(default=None, min_length=8, max_length=128)


class InstructorUpdate(BaseModel):
    assigned_vehicle_id: UUID | None = None
    user_id: UUID | None = None
    employee_code: str | None = Field(default=None, min_length=2, max_length=50)
    full_name: str | None = Field(default=None, min_length=2, max_length=200)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, min_length=7, max_length=30)
    gender: str | None = Field(default=None, pattern=r"^(female|male|non_binary|unspecified)$")
    licence_number: str | None = Field(default=None, min_length=3, max_length=80)
    licence_expiry: date | None = None
    specializations: list[str] | None = None
    hourly_rate: Decimal | None = Field(default=None, ge=Decimal("0"))
    max_daily_lessons: int | None = Field(default=None, gt=0, le=24)
    working_hours: dict[str, Any] | None = None
    is_active: bool | None = None


class InstructorAccountUpdateRequest(BaseModel):
    """Owner-only payload to provision/reset instructor login or toggle active access."""

    login_email: EmailStr | None = None
    temp_password: str | None = Field(default=None, min_length=8, max_length=128)
    is_active: bool | None = None


class InstructorRead(TimestampedRead):
    school_id: UUID
    user_id: UUID | None = None
    employee_code: str
    full_name: str
    email: str | None = None
    phone: str
    gender: str | None = None
    licence_number: str
    licence_expiry: date | None = None
    specializations: list[str] | None = None
    hourly_rate: Decimal
    max_daily_lessons: int
    working_hours: dict[str, Any] | None = None
    is_active: bool
    has_login_account: bool = False
    login_active: bool = False
