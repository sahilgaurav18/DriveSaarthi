"""Student and enrollment schemas."""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field

from app.models.base import EnrollmentStatus, StudentStatus
from app.schemas.common import TimestampedRead


class StudentCreate(BaseModel):
    user_id: UUID | None = None
    admission_number: str | None = Field(default=None, max_length=50)
    full_name: str = Field(min_length=2, max_length=200)
    email: EmailStr | None = None
    phone: str = Field(min_length=7, max_length=30)
    date_of_birth: date | None = None
    gender: str | None = Field(default=None, max_length=30)
    blood_group: str | None = Field(default=None, max_length=10)
    guardian_name: str | None = Field(default=None, max_length=200)
    emergency_contact_name: str | None = Field(default=None, max_length=200)
    emergency_contact_phone: str | None = Field(default=None, max_length=30)
    address: str | None = None
    city: str | None = Field(default=None, max_length=120)
    state: str | None = Field(default=None, max_length=120)
    pincode: str | None = Field(default=None, max_length=20)
    id_proof_type: str | None = Field(default=None, max_length=50)
    id_proof_number: str | None = Field(default=None, max_length=100)
    id_proof_document_path: str | None = Field(default=None, max_length=500)
    photo_path: str | None = Field(default=None, max_length=500)
    admission_date: date | None = None
    status: StudentStatus = StudentStatus.ACTIVE
    notes: str | None = None


class StudentUpdate(BaseModel):
    user_id: UUID | None = None
    full_name: str | None = Field(default=None, min_length=2, max_length=200)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, min_length=7, max_length=30)
    date_of_birth: date | None = None
    gender: str | None = Field(default=None, max_length=30)
    blood_group: str | None = Field(default=None, max_length=10)
    guardian_name: str | None = Field(default=None, max_length=200)
    emergency_contact_name: str | None = Field(default=None, max_length=200)
    emergency_contact_phone: str | None = Field(default=None, max_length=30)
    address: str | None = None
    city: str | None = Field(default=None, max_length=120)
    state: str | None = Field(default=None, max_length=120)
    pincode: str | None = Field(default=None, max_length=20)
    id_proof_type: str | None = Field(default=None, max_length=50)
    id_proof_number: str | None = Field(default=None, max_length=100)
    id_proof_document_path: str | None = Field(default=None, max_length=500)
    photo_path: str | None = Field(default=None, max_length=500)
    status: StudentStatus | None = None
    notes: str | None = None


class StudentRead(TimestampedRead):
    school_id: UUID
    user_id: UUID | None = None
    admission_number: str
    full_name: str
    email: str | None = None
    phone: str
    date_of_birth: date | None = None
    gender: str | None = None
    blood_group: str | None = None
    guardian_name: str | None = None
    emergency_contact_name: str | None = None
    emergency_contact_phone: str | None = None
    address: str | None = None
    city: str | None = None
    state: str | None = None
    pincode: str | None = None
    id_proof_type: str | None = None
    id_proof_number: str | None = None
    id_proof_document_path: str | None = None
    photo_path: str | None = None
    admission_date: date
    status: StudentStatus
    notes: str | None = None
    # Derived active enrollment summary (read from existing enrollments & courses tables)
    enrollment_id: UUID | None = None
    course_id: UUID | None = None
    course_name: str | None = None
    assigned_instructor_id: UUID | None = None
    agreed_fee: Decimal = Decimal("0.00")
    completed_lessons: int = 0
    lesson_balance_adjusted: int = 0
    extra_lessons_charged: int = 0
    total_lessons: int = 0
    remaining_lessons: int = 0
    signature_document_path: str | None = None
    signed_at: datetime | None = None


class EnrollmentCreate(BaseModel):
    course_id: UUID
    assigned_instructor_id: UUID | None = None
    start_date: date | None = None
    target_completion_date: date | None = None
    agreed_fee: Decimal | None = Field(default=None, ge=Decimal("0"))
    discount_amount: Decimal = Field(default=Decimal("0.00"), ge=Decimal("0"))
    auto_create_invoice: bool = True


class EnrollmentUpdate(BaseModel):
    assigned_instructor_id: UUID | None = None
    start_date: date | None = None
    target_completion_date: date | None = None
    status: EnrollmentStatus | None = None
    completed_lessons: int | None = Field(default=None, ge=0)


class EnrollmentSignatureRequest(BaseModel):
    """Attach a private Supabase Storage signature PNG uploaded under `{school_id}/signatures/`."""

    signature_document_path: str = Field(min_length=5, max_length=500)
    signed_by_name: str = Field(min_length=2, max_length=200)


class EnrollmentRead(TimestampedRead):
    school_id: UUID
    student_id: UUID
    course_id: UUID
    assigned_instructor_id: UUID | None = None
    enrolled_at: datetime
    start_date: date | None = None
    target_completion_date: date | None = None
    agreed_fee: Decimal
    discount_amount: Decimal
    completed_lessons: int
    lesson_balance_adjusted: int = 0
    extra_lessons_charged: int = 0
    total_lessons: int = 0
    remaining_lessons: int = 0
    signature_document_path: str | None = None
    signed_at: datetime | None = None
    signed_by_name: str | None = None
    signed_by_user_id: UUID | None = None
    status: EnrollmentStatus


class EnrollmentSignatureUploadResponse(BaseModel):
    """Response returned after uploading a private e-signature directly to Supabase Storage."""

    enrollment: EnrollmentRead
    signed_url: str | None = None
    expires_in: int = 300
