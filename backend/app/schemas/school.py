"""Driving school and school membership schemas."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator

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
    lesson_open_hour: int | None = Field(default=None, ge=0, le=23)
    lesson_close_hour: int | None = Field(default=None, ge=1, le=24)
    operating_timezone: str | None = Field(default=None, max_length=40)
    late_cancel_hours: int | None = Field(default=None, ge=0, le=72)
    extra_lesson_fee: Decimal | None = Field(default=None, ge=Decimal("0"))
    default_gst_rate: Decimal | None = Field(default=None, ge=Decimal("0"), le=Decimal("28"))
    is_active: bool | None = None

    @field_validator("operating_timezone")
    @classmethod
    def validate_timezone(cls, value: str | None) -> str | None:
        if value is None:
            return None
        tz_name = value.strip()
        try:
            ZoneInfo(tz_name)
        except ZoneInfoNotFoundError as exc:
            raise ValueError(f"Unknown operating timezone: {tz_name!r}.") from exc
        return tz_name

    @model_validator(mode="after")
    def validate_lesson_hours(self) -> SchoolUpdate:
        if (
            self.lesson_open_hour is not None
            and self.lesson_close_hour is not None
            and self.lesson_close_hour <= self.lesson_open_hour
        ):
            raise ValueError("lesson_close_hour must be greater than lesson_open_hour.")
        return self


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
    lesson_open_hour: int = 6
    lesson_close_hour: int = 20
    operating_timezone: str = "Asia/Kolkata"
    late_cancel_hours: int = 3
    extra_lesson_fee: Decimal = Decimal("450.00")
    default_gst_rate: Decimal = Decimal("18.00")
    subscription_plan: str
    subscription_status: SubscriptionStatus
    is_active: bool


class SchoolMemberCreate(BaseModel):
    user_email: EmailStr
    role: UserRole = UserRole.STAFF


class StaffCreateRequest(BaseModel):
    """Owner-only payload to create a Staff profile (and optional login account).

    Role is always enforced server-side as `staff` and cannot be overridden.
    """

    full_name: str = Field(min_length=2, max_length=200)
    email: EmailStr
    phone: str = Field(min_length=7, max_length=30)
    create_login: bool = False
    temp_password: str | None = Field(default=None, min_length=8, max_length=128)


class MemberAccountUpdateRequest(BaseModel):
    """Owner-only payload to activate/deactivate a member or provision/reset a temporary password."""

    is_active: bool | None = None
    temp_password: str | None = Field(default=None, min_length=8, max_length=128)


class SchoolMemberUpdate(BaseModel):
    role: UserRole | None = None
    is_active: bool | None = None


class SchoolMemberRead(ORMModel):
    id: UUID
    school_id: UUID
    user_id: UUID
    user_email: str | None = None
    user_full_name: str | None = None
    user_phone: str | None = None
    role: UserRole
    is_active: bool
    has_login_account: bool = True
    joined_at: datetime
