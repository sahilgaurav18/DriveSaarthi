"""Pydantic schemas for the Owner module (`/api/v1/owners/*`)."""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.common import ORMModel


class OwnerSchoolSummary(ORMModel):
    id: UUID
    name: str
    slug: str
    email: str | None = None
    phone: str | None = None
    city: str | None = None
    is_active: bool


class OwnerProfileRead(ORMModel):
    id: UUID
    user_id: UUID
    full_name: str
    email: str | None = None
    phone: str
    address: str | None = None
    business_name: str | None = None
    business_address: str | None = None
    business_phone: str | None = None
    is_active: bool
    created_at: datetime
    updated_at: datetime
    role: str = "school_owner"
    schools: list[OwnerSchoolSummary] = Field(default_factory=list)


class OwnerProfileUpdate(BaseModel):
    """Self-editable owner fields ONLY (never role, user_id, email, is_active, or id)."""

    full_name: str | None = Field(default=None, min_length=2, max_length=200)
    phone: str | None = Field(default=None, min_length=7, max_length=30)
    address: str | None = Field(default=None, max_length=1000)
    business_name: str | None = Field(default=None, max_length=200)
    business_address: str | None = Field(default=None, max_length=1000)
    business_phone: str | None = Field(default=None, max_length=30)


class OwnerTransactionItem(BaseModel):
    id: UUID
    receipt_number: str
    student_id: UUID
    student_name: str | None = None
    invoice_id: UUID | None = None
    invoice_number: str | None = None
    course_name: str | None = None
    amount: Decimal
    refunded_amount: Decimal = Decimal("0.00")
    method: str
    status: str
    transaction_reference: str | None = None
    paid_at: datetime


class OwnerDashboardResponse(BaseModel):
    owner: OwnerProfileRead
    school: OwnerSchoolSummary
    total_instructors: int
    active_instructors: int
    total_students: int
    active_students: int
    total_bookings: int
    upcoming_bookings: int
    completed_bookings_this_month: int
    total_collected_revenue: Decimal
    monthly_revenue: Decimal
    total_expenses: Decimal
    net_revenue: Decimal
    pending_payments_amount: Decimal
    failed_payments_count: int
    refunded_amount: Decimal
    recent_transactions: list[OwnerTransactionItem] = Field(default_factory=list)


class OwnerInstructorListItem(BaseModel):
    id: UUID
    employee_code: str
    full_name: str
    email: str | None = None
    phone: str
    licence_number: str
    licence_expiry: date | None = None
    assigned_courses: list[str] = Field(default_factory=list)
    availability: dict[str, Any] | None = None
    hourly_rate: Decimal
    max_daily_lessons: int
    is_active: bool
    total_bookings: int = 0
    upcoming_bookings: int = 0


class OwnerInstructorBookingItem(BaseModel):
    id: UUID
    student_id: UUID
    student_name: str | None = None
    lesson_number: int | None = None
    scheduled_start: datetime
    scheduled_end: datetime
    status: str
    pickup_location: str | None = None


class OwnerInstructorDetailResponse(OwnerInstructorListItem):
    recent_bookings: list[OwnerInstructorBookingItem] = Field(default_factory=list)


class OwnerStudentListItem(BaseModel):
    id: UUID
    admission_number: str
    full_name: str
    email: str | None = None
    phone: str
    status: str
    admission_date: date
    course_name: str | None = None
    assigned_instructor_id: UUID | None = None
    assigned_instructor_name: str | None = None
    total_paid: Decimal = Decimal("0.00")
    pending_balance: Decimal = Decimal("0.00")
    total_bookings: int = 0


class OwnerStudentEnrollmentItem(BaseModel):
    id: UUID
    course_id: UUID
    course_name: str | None = None
    assigned_instructor_id: UUID | None = None
    assigned_instructor_name: str | None = None
    agreed_fee: Decimal
    discount_amount: Decimal
    completed_lessons: int
    status: str
    start_date: date | None = None


class OwnerStudentProgressItem(BaseModel):
    id: UUID
    skill_area: str
    score: int
    status: str
    instructor_remarks: str | None = None
    evaluated_at: datetime


class OwnerStudentDetailResponse(OwnerStudentListItem):
    address: str | None = None
    city: str | None = None
    state: str | None = None
    date_of_birth: date | None = None
    enrollments: list[OwnerStudentEnrollmentItem] = Field(default_factory=list)
    progress: list[OwnerStudentProgressItem] = Field(default_factory=list)
    payments: list[OwnerTransactionItem] = Field(default_factory=list)
    bookings: list[OwnerInstructorBookingItem] = Field(default_factory=list)


class RevenueBucketItem(BaseModel):
    period: str
    gross_revenue: Decimal
    refunded_amount: Decimal
    net_revenue: Decimal
    payment_count: int


class CourseRevenueItem(BaseModel):
    course_id: UUID | None = None
    course_name: str
    amount: Decimal
    payment_count: int


class StatusAmountSummary(BaseModel):
    count: int
    amount: Decimal


class OwnerRevenueSummaryResponse(BaseModel):
    start_date: date | None = None
    end_date: date | None = None
    total_revenue: Decimal
    net_revenue: Decimal
    total_successful_payments: StatusAmountSummary
    pending_payments: StatusAmountSummary
    failed_payments: StatusAmountSummary
    refunded_payments: StatusAmountSummary
    daily_revenue: Decimal
    weekly_revenue: Decimal
    monthly_revenue: Decimal
    yearly_revenue: Decimal
    by_course: list[CourseRevenueItem] = Field(default_factory=list)
    by_method: dict[str, Decimal] = Field(default_factory=dict)
    recent_transactions: list[OwnerTransactionItem] = Field(default_factory=list)

