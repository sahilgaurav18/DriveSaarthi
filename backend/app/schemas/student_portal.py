"""Schemas for the unified Student Portal overview, course orders, certificates, and receipts."""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.booking import BookingRead
from app.schemas.licence import LicenceApplicationRead
from app.schemas.notification import NotificationRead
from app.schemas.payment import InvoiceRead, PaymentRead
from app.schemas.progress import StudentProgressSummary
from app.schemas.student_lifecycle import StudentRead


class PublicCourseOption(BaseModel):
    """Minimal safe public course listing for prospective or pre-admission students."""

    id: UUID
    school_id: UUID
    name: str
    code: str
    description: str | None = None
    vehicle_category: str
    duration_days: int
    total_lessons: int
    lesson_duration_minutes: int
    base_fee: Decimal
    includes_licence_assistance: bool = False
    syllabus: list[Any] | dict[str, Any] | None = None


class StudentSchoolSummary(BaseModel):
    id: UUID
    name: str
    slug: str
    city: str | None = None
    address: str | None = None
    phone: str | None = None
    email: str | None = None
    lesson_open_hour: int = 6
    lesson_close_hour: int = 20
    operating_timezone: str = "Asia/Kolkata"
    default_gst_rate: Decimal = Decimal("18.00")


class StudentCourseSummary(BaseModel):
    id: UUID
    name: str
    code: str
    description: str | None = None
    vehicle_category: str
    duration_days: int
    total_lessons: int
    lesson_duration_minutes: int
    base_fee: Decimal
    includes_licence_assistance: bool = False
    syllabus: list[Any] | dict[str, Any] | None = None
    is_active: bool = True


class StudentInstructorSummary(BaseModel):
    """Student-safe instructor view (omits payroll, employee code, and licence secrets)."""

    id: UUID
    full_name: str
    gender: str | None = None
    phone: str | None = None
    email: str | None = None
    specializations: list[str] | dict[str, Any] | None = None
    working_hours: dict[str, Any] | list[Any] | None = None
    is_active: bool = True
    assigned_course_names: list[str] = Field(default_factory=list)
    vehicle_label: str | None = None
    next_class_at: datetime | None = None


class StudentEnrollmentOverview(BaseModel):
    id: UUID
    school_id: UUID
    student_id: UUID
    course_id: UUID
    course: StudentCourseSummary
    assigned_instructor_id: UUID | None = None
    instructor: StudentInstructorSummary | None = None
    enrolled_at: datetime
    start_date: date | None = None
    target_completion_date: date | None = None
    agreed_fee: Decimal
    discount_amount: Decimal
    completed_lessons: int
    lesson_balance_adjusted: int = 0
    extra_lessons_charged: int = 0
    total_lessons: int
    remaining_lessons: int
    progress_percent: int = 0
    status: str
    display_status: str  # pending_payment | enrollment_pending | active | in_progress | completed | cancelled
    payment_status: str  # unpaid | partially_paid | paid | waived
    invoice_id: UUID | None = None
    invoice_number: str | None = None
    invoice_total: Decimal = Decimal("0.00")
    amount_paid: Decimal = Decimal("0.00")
    balance_due: Decimal = Decimal("0.00")
    signature_document_path: str | None = None
    signed_at: datetime | None = None
    next_booking: BookingRead | None = None


class StudentBookingDetail(BookingRead):
    course_name: str | None = None
    instructor_name: str | None = None
    vehicle_label: str | None = None


class StudentPaymentSummary(BaseModel):
    total_billed: Decimal = Decimal("0.00")
    total_paid: Decimal = Decimal("0.00")
    outstanding_balance: Decimal = Decimal("0.00")
    overdue_amount: Decimal = Decimal("0.00")
    pending_invoices_count: int = 0


class StudentActivityItem(BaseModel):
    id: str
    category: str  # enrollment | payment | instructor | booking | progress | admission | notification | licence
    title: str
    description: str
    timestamp: datetime
    status: str | None = None


class StudentCertificateItem(BaseModel):
    """Derived strictly from real completed enrollments (no synthetic certificates)."""

    certificate_code: str
    enrollment_id: UUID
    student_id: UUID
    student_name: str
    admission_number: str
    school_name: str
    school_city: str | None = None
    course_id: UUID
    course_name: str
    course_code: str
    vehicle_category: str
    instructor_name: str | None = None
    total_lessons: int
    completed_lessons: int
    start_date: date | None = None
    completed_on: date | None = None
    average_score: Decimal | None = None


class StudentOrderRequest(BaseModel):
    course_id: UUID
    preferred_instructor_id: UUID | None = None
    start_date: date | None = None
    notes: str | None = Field(default=None, max_length=500)


class StudentOrderResponse(BaseModel):
    enrollment: StudentEnrollmentOverview
    invoice: InvoiceRead | None = None
    duplicate_prevented: bool = False
    message: str


class StudentPaymentReceiptResponse(BaseModel):
    payment: PaymentRead
    invoice: InvoiceRead | None = None
    student_name: str
    admission_number: str
    student_email: str | None = None
    student_phone: str
    course_name: str | None = None
    school: StudentSchoolSummary


class StudentDashboardStats(BaseModel):
    total_enrolled_courses: int = 0
    active_courses: int = 0
    completed_courses: int = 0
    pending_courses: int = 0
    upcoming_classes: int = 0
    completed_classes: int = 0
    missed_classes: int = 0
    attendance_rate: float | None = None
    pending_payments_amount: Decimal = Decimal("0.00")
    overall_learning_progress: int = 0
    certificates_earned: int = 0
    unread_notifications: int = 0


class StudentPortalOverview(BaseModel):
    student: StudentRead
    school: StudentSchoolSummary
    stats: StudentDashboardStats
    enrollments: list[StudentEnrollmentOverview]
    available_courses: list[StudentCourseSummary] = Field(default_factory=list)
    instructors: list[StudentInstructorSummary]
    upcoming_bookings: list[StudentBookingDetail]
    recent_bookings: list[StudentBookingDetail]
    payment_summary: StudentPaymentSummary
    invoices: list[InvoiceRead]
    payments: list[PaymentRead]
    progress: StudentProgressSummary
    licences: list[LicenceApplicationRead]
    certificates: list[StudentCertificateItem]
    notifications: list[NotificationRead]
    recent_activities: list[StudentActivityItem]
