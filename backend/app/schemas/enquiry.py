"""Pydantic schemas for enquiries, follow-up notes, and conversion."""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field

from app.schemas.common import ORMModel, TimestampedRead

EnquiryStatus = Literal[
    "new",
    "assigned",
    "in_progress",
    "responded",
    "closed",
    "contacted",
    "follow_up",
    "admission_interested",
    "converted",
    "lost",
]


class EnquiryNoteCreate(BaseModel):
    note: str = Field(min_length=1, max_length=2000)
    follow_up_date: date | None = None
    is_internal: bool = True


class EnquiryNoteRead(ORMModel):
    id: UUID
    enquiry_id: UUID
    author_user_id: UUID | None = None
    note: str
    is_internal: bool = True
    follow_up_date: date | None = None
    created_at: datetime


class EnquiryCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=200)
    phone: str = Field(min_length=7, max_length=30)
    email: EmailStr | None = None
    source: str = Field(default="Walk-in", max_length=60)
    interested_course_id: UUID | None = None
    preferred_time: str | None = Field(default=None, max_length=80)
    status: EnquiryStatus = "new"
    follow_up_date: date | None = None
    assigned_staff_id: UUID | None = None
    notes: str | None = None


class StudentSupportRequest(BaseModel):
    school_id: UUID
    subject: str = Field(min_length=2, max_length=200)
    message: str = Field(min_length=1, max_length=2000)
    interested_course_id: UUID | None = None


class EnquiryUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=200)
    phone: str | None = Field(default=None, min_length=7, max_length=30)
    email: EmailStr | None = None
    source: str | None = Field(default=None, max_length=60)
    interested_course_id: UUID | None = None
    preferred_time: str | None = Field(default=None, max_length=80)
    status: EnquiryStatus | None = None
    follow_up_date: date | None = None
    assigned_staff_id: UUID | None = None
    notes: str | None = None
    is_archived: bool | None = None


class EnquiryConvertRequest(BaseModel):
    course_id: UUID | None = None
    assigned_instructor_id: UUID | None = None
    agreed_fee: Decimal | None = Field(default=None, ge=Decimal("0"))


class EnquiryRead(TimestampedRead):
    school_id: UUID
    user_id: UUID | None = None
    subject: str | None = None
    full_name: str
    phone: str
    email: str | None = None
    source: str
    interested_course_id: UUID | None = None
    preferred_time: str | None = None
    status: EnquiryStatus
    follow_up_date: date | None = None
    assigned_staff_id: UUID | None = None
    converted_student_id: UUID | None = None
    notes: str | None = None
    is_archived: bool
    owner_approval_status: Literal["pending", "approved", "rejected"] | None = None
    owner_approval_reason: str | None = None
    follow_up_notes: list[EnquiryNoteRead] = Field(default_factory=list)


class EnquiryConvertResponse(BaseModel):
    enquiry: EnquiryRead
    student_id: UUID
    enrollment_id: UUID | None = None
    message: str


class PublicSchoolOption(BaseModel):
    id: UUID
    name: str
    slug: str
    city: str | None = None


class PublicEnquiryCreate(BaseModel):
    school_id: UUID | None = None
    school_slug: str | None = Field(default=None, max_length=120)
    full_name: str = Field(min_length=2, max_length=200)
    phone: str = Field(min_length=10, max_length=20)
    email: EmailStr | None = None
    course_name: str | None = Field(default=None, max_length=200)
    notes: str | None = Field(default=None, max_length=1000)
    website: str | None = Field(default=None, max_length=200)  # Honeypot anti-spam field


class EnquiryApprovalDecision(BaseModel):
    status: Literal["approved", "rejected"]
    decision_note: str = Field(min_length=1, max_length=1000)


class StudentAdmissionUpdate(BaseModel):
    admission_status: Literal[
        "admission_processing",
        "documents_pending",
        "payment_pending",
        "admitted",
        "rejected",
        "cancelled",
    ]
    confirmation_note: str | None = Field(default=None, max_length=1000)


class PublicEnquiryResponse(BaseModel):
    id: UUID
    school_id: UUID
    school_name: str
    reference: str
    message: str

