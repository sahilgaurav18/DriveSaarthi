"""Dashboard analytics and reporting schemas."""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel


class DashboardSummaryResponse(BaseModel):
    total_students: int
    active_students: int
    total_instructors: int
    active_instructors: int
    total_vehicles: int
    active_vehicles: int
    upcoming_bookings: int
    completed_bookings_this_month: int
    total_revenue_collected: Decimal
    revenue_this_month: Decimal
    total_expenses: Decimal = Decimal("0.00")
    expenses_this_month: Decimal = Decimal("0.00")
    net_operating_balance: Decimal = Decimal("0.00")
    pending_fees_balance: Decimal
    pending_licence_applications: int
    open_enquiries: int = 0
    due_followups: int = 0
    expiring_documents_30_days: int


class RevenueReportItem(BaseModel):
    period: str
    amount: Decimal
    payment_count: int


class RevenueReportResponse(BaseModel):
    start_date: date | None
    end_date: date | None
    total_collected: Decimal
    total_adjustments: Decimal = Decimal("0.00")
    verified_revenue: Decimal = Decimal("0.00")
    total_expenses: Decimal = Decimal("0.00")
    net_operating_balance: Decimal = Decimal("0.00")
    total_invoiced: Decimal
    total_outstanding: Decimal
    by_method: dict[str, Decimal]
    by_month: list[RevenueReportItem]


class InstructorUtilizationItem(BaseModel):
    instructor_id: UUID
    instructor_name: str
    total_bookings: int
    completed_lessons: int
    cancelled_bookings: int
    average_rating: float | None


class ExpiringItem(BaseModel):
    entity_type: str  # "vehicle_insurance", "vehicle_puc", "vehicle_fitness", "instructor_licence", "student_licence"
    entity_id: UUID
    label: str
    expiry_date: date
    days_remaining: int
