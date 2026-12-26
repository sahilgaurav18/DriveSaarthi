"""Analytics, dashboard KPIs, revenue, utilization, and expiry alert queries."""

from __future__ import annotations

import uuid
from collections import defaultdict
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.base import (
    BookingStatus,
    InvoiceStatus,
    LicenceStatus,
    PaymentStatus,
    StudentStatus,
    VehicleStatus,
)
from app.models.booking import Booking
from app.models.instructor import Instructor
from app.models.licence import LicenceApplication
from app.models.payment import Invoice, Payment
from app.models.student import Student
from app.models.vehicle import Vehicle
from app.schemas.report import (
    DashboardSummaryResponse,
    ExpiringItem,
    InstructorUtilizationItem,
    RevenueReportItem,
    RevenueReportResponse,
)

OPEN_LICENCE_STATUSES: tuple[str, ...] = (
    LicenceStatus.DRAFT.value,
    LicenceStatus.SUBMITTED.value,
    LicenceStatus.UNDER_REVIEW.value,
    LicenceStatus.SLOT_BOOKED.value,
    LicenceStatus.TEST_SCHEDULED.value,
)


def get_expiring_items(
    db: Session,
    *,
    school_id: uuid.UUID,
    within_days: int = 30,
) -> list[ExpiringItem]:
    """Return vehicle compliance docs, instructor licences, and student licences expiring soon."""
    today = date.today()
    cutoff = today + timedelta(days=within_days)
    items: list[ExpiringItem] = []

    vehicles = db.execute(
        select(Vehicle).where(
            Vehicle.school_id == school_id,
            Vehicle.status != VehicleStatus.INACTIVE.value,
        )
    ).scalars().all()
    for vehicle in vehicles:
        for attr, entity_type, label_suffix in (
            ("insurance_expiry", "vehicle_insurance", "Insurance"),
            ("puc_expiry", "vehicle_puc", "PUC"),
            ("fitness_expiry", "vehicle_fitness", "Fitness"),
        ):
            exp: date | None = getattr(vehicle, attr)
            if exp is not None and exp <= cutoff:
                items.append(
                    ExpiringItem(
                        entity_type=entity_type,
                        entity_id=vehicle.id,
                        label=f"{vehicle.registration_number} - {label_suffix}",
                        expiry_date=exp,
                        days_remaining=(exp - today).days,
                    )
                )

    instructors = db.execute(
        select(Instructor).where(
            Instructor.school_id == school_id,
            Instructor.is_active.is_(True),
            Instructor.licence_expiry.is_not(None),
            Instructor.licence_expiry <= cutoff,
        )
    ).scalars().all()
    for inst in instructors:
        assert inst.licence_expiry is not None
        items.append(
            ExpiringItem(
                entity_type="instructor_licence",
                entity_id=inst.id,
                label=f"{inst.full_name} ({inst.licence_number})",
                expiry_date=inst.licence_expiry,
                days_remaining=(inst.licence_expiry - today).days,
            )
        )

    licences = db.execute(
        select(LicenceApplication).where(
            LicenceApplication.school_id == school_id,
            LicenceApplication.expiry_date.is_not(None),
            LicenceApplication.expiry_date <= cutoff,
        )
    ).scalars().all()
    for lic in licences:
        assert lic.expiry_date is not None
        items.append(
            ExpiringItem(
                entity_type="student_licence",
                entity_id=lic.id,
                label=f"{lic.licence_type.title()} Licence ({lic.licence_number or lic.vehicle_class})",
                expiry_date=lic.expiry_date,
                days_remaining=(lic.expiry_date - today).days,
            )
        )

    items.sort(key=lambda item: item.expiry_date)
    return items


def build_dashboard_summary(db: Session, *, school_id: uuid.UUID) -> DashboardSummaryResponse:
    """Compute core KPI summary for a driving school's dashboard."""
    now = datetime.now(timezone.utc)
    month_start = datetime(now.year, now.month, 1, tzinfo=timezone.utc)

    total_students = db.execute(
        select(func.count(Student.id)).where(Student.school_id == school_id)
    ).scalar_one()
    active_students = db.execute(
        select(func.count(Student.id)).where(
            Student.school_id == school_id,
            Student.status == StudentStatus.ACTIVE.value,
        )
    ).scalar_one()

    total_instructors = db.execute(
        select(func.count(Instructor.id)).where(Instructor.school_id == school_id)
    ).scalar_one()
    active_instructors = db.execute(
        select(func.count(Instructor.id)).where(
            Instructor.school_id == school_id,
            Instructor.is_active.is_(True),
        )
    ).scalar_one()

    total_vehicles = db.execute(
        select(func.count(Vehicle.id)).where(Vehicle.school_id == school_id)
    ).scalar_one()
    active_vehicles = db.execute(
        select(func.count(Vehicle.id)).where(
            Vehicle.school_id == school_id,
            Vehicle.status == VehicleStatus.ACTIVE.value,
        )
    ).scalar_one()

    upcoming_bookings = db.execute(
        select(func.count(Booking.id)).where(
            Booking.school_id == school_id,
            Booking.scheduled_start >= now,
            Booking.status.in_((BookingStatus.SCHEDULED.value, BookingStatus.CONFIRMED.value)),
        )
    ).scalar_one()
    completed_bookings_this_month = db.execute(
        select(func.count(Booking.id)).where(
            Booking.school_id == school_id,
            Booking.status == BookingStatus.COMPLETED.value,
            Booking.scheduled_start >= month_start,
        )
    ).scalar_one()

    total_revenue = Decimal(
        str(
            db.execute(
                select(func.coalesce(func.sum(Payment.amount), Decimal("0.00"))).where(
                    Payment.school_id == school_id,
                    Payment.status == PaymentStatus.COMPLETED.value,
                )
            ).scalar_one()
        )
    ).quantize(Decimal("0.01"))

    revenue_this_month = Decimal(
        str(
            db.execute(
                select(func.coalesce(func.sum(Payment.amount), Decimal("0.00"))).where(
                    Payment.school_id == school_id,
                    Payment.status == PaymentStatus.COMPLETED.value,
                    Payment.paid_at >= month_start,
                )
            ).scalar_one()
        )
    ).quantize(Decimal("0.01"))

    pending_balance = Decimal(
        str(
            db.execute(
                select(func.coalesce(func.sum(Invoice.balance_due), Decimal("0.00"))).where(
                    Invoice.school_id == school_id,
                    Invoice.status.in_(
                        (
                            InvoiceStatus.ISSUED.value,
                            InvoiceStatus.PARTIALLY_PAID.value,
                            InvoiceStatus.OVERDUE.value,
                        )
                    ),
                )
            ).scalar_one()
        )
    ).quantize(Decimal("0.01"))

    pending_licences = db.execute(
        select(func.count(LicenceApplication.id)).where(
            LicenceApplication.school_id == school_id,
            LicenceApplication.status.in_(OPEN_LICENCE_STATUSES),
        )
    ).scalar_one()

    expiring_count = len(get_expiring_items(db, school_id=school_id, within_days=30))

    return DashboardSummaryResponse(
        total_students=total_students,
        active_students=active_students,
        total_instructors=total_instructors,
        active_instructors=active_instructors,
        total_vehicles=total_vehicles,
        active_vehicles=active_vehicles,
        upcoming_bookings=upcoming_bookings,
        completed_bookings_this_month=completed_bookings_this_month,
        total_revenue_collected=total_revenue,
        revenue_this_month=revenue_this_month,
        pending_fees_balance=pending_balance,
        pending_licence_applications=pending_licences,
        expiring_documents_30_days=expiring_count,
    )


def build_revenue_report(
    db: Session,
    *,
    school_id: uuid.UUID,
    start_date: date | None = None,
    end_date: date | None = None,
) -> RevenueReportResponse:
    """Compute payment revenue breakdown by method and month (DB-agnostic)."""
    pay_stmt = select(Payment).where(
        Payment.school_id == school_id,
        Payment.status == PaymentStatus.COMPLETED.value,
    )
    inv_stmt = select(Invoice).where(
        Invoice.school_id == school_id,
        Invoice.status != InvoiceStatus.CANCELLED.value,
    )
    if start_date is not None:
        start_dt = datetime.combine(start_date, time.min, tzinfo=timezone.utc)
        pay_stmt = pay_stmt.where(Payment.paid_at >= start_dt)
        inv_stmt = inv_stmt.where(Invoice.created_at >= start_dt)
    if end_date is not None:
        end_dt = datetime.combine(end_date, time.max, tzinfo=timezone.utc)
        pay_stmt = pay_stmt.where(Payment.paid_at <= end_dt)
        inv_stmt = inv_stmt.where(Invoice.created_at <= end_dt)

    payments = db.execute(pay_stmt).scalars().all()
    invoices = db.execute(inv_stmt).scalars().all()

    by_method: dict[str, Decimal] = defaultdict(lambda: Decimal("0.00"))
    by_month_amt: dict[str, Decimal] = defaultdict(lambda: Decimal("0.00"))
    by_month_cnt: dict[str, int] = defaultdict(int)
    total_collected = Decimal("0.00")

    for payment in payments:
        amt = Decimal(str(payment.amount)).quantize(Decimal("0.01"))
        total_collected += amt
        by_method[payment.method] += amt
        period = payment.paid_at.strftime("%Y-%m")
        by_month_amt[period] += amt
        by_month_cnt[period] += 1

    total_invoiced = sum((Decimal(str(i.total_amount)) for i in invoices), Decimal("0.00")).quantize(
        Decimal("0.01")
    )
    total_outstanding = sum(
        (Decimal(str(i.balance_due)) for i in invoices), Decimal("0.00")
    ).quantize(Decimal("0.01"))

    monthly_items = [
        RevenueReportItem(
            period=period,
            amount=by_month_amt[period].quantize(Decimal("0.01")),
            payment_count=by_month_cnt[period],
        )
        for period in sorted(by_month_amt.keys())
    ]

    return RevenueReportResponse(
        start_date=start_date,
        end_date=end_date,
        total_collected=total_collected.quantize(Decimal("0.01")),
        total_invoiced=total_invoiced,
        total_outstanding=total_outstanding,
        by_method={k: v.quantize(Decimal("0.01")) for k, v in sorted(by_method.items())},
        by_month=monthly_items,
    )


def build_instructor_utilization(
    db: Session,
    *,
    school_id: uuid.UUID,
) -> list[InstructorUtilizationItem]:
    """Compute booking counts and average rating per instructor."""
    instructors = db.execute(
        select(Instructor)
        .where(Instructor.school_id == school_id)
        .order_by(Instructor.full_name.asc())
    ).scalars().all()

    bookings = db.execute(
        select(Booking).where(Booking.school_id == school_id)
    ).scalars().all()

    stats: dict[uuid.UUID, list[Booking]] = defaultdict(list)
    for booking in bookings:
        stats[booking.instructor_id].append(booking)

    results: list[InstructorUtilizationItem] = []
    for inst in instructors:
        rows = stats.get(inst.id, [])
        ratings = [b.rating for b in rows if b.rating is not None]
        avg_rating = round(sum(ratings) / len(ratings), 2) if ratings else None
        results.append(
            InstructorUtilizationItem(
                instructor_id=inst.id,
                instructor_name=inst.full_name,
                total_bookings=len(rows),
                completed_lessons=sum(
                    1 for b in rows if b.status == BookingStatus.COMPLETED.value
                ),
                cancelled_bookings=sum(
                    1 for b in rows if b.status == BookingStatus.CANCELLED.value
                ),
                average_rating=avg_rating,
            )
        )
    return results
