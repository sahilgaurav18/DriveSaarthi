"""Optimized analytics, dashboard KPIs, revenue, expenses, utilization, and expiry queries."""

from __future__ import annotations

import uuid
from collections import defaultdict
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal

from sqlalchemy import case, func, select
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
from app.models.enquiry import Enquiry
from app.models.expense import Expense
from app.models.instructor import Instructor
from app.models.licence import LicenceApplication
from app.models.payment import Invoice, Payment
from app.models.payment_adjustment import PaymentAdjustment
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


def _d(val: object) -> Decimal:
    return Decimal(str(val or "0")).quantize(Decimal("0.01"))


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
    """Compute core KPI summary using a SINGLE consolidated SQL round trip."""
    now = datetime.now(timezone.utc)
    today = now.date()
    month_start = datetime(now.year, now.month, 1, tzinfo=timezone.utc)
    month_start_date = date(now.year, now.month, 1)
    cutoff_30 = today + timedelta(days=30)

    # Single SQL statement with correlated scalar subqueries (cuts 15 round trips -> 1!)
    kpi_stmt = select(
        select(func.count(Student.id)).where(Student.school_id == school_id).scalar_subquery().label("total_students"),
        select(func.count(Student.id)).where(Student.school_id == school_id, Student.status == StudentStatus.ACTIVE.value).scalar_subquery().label("active_students"),
        select(func.count(Instructor.id)).where(Instructor.school_id == school_id).scalar_subquery().label("total_instructors"),
        select(func.count(Instructor.id)).where(Instructor.school_id == school_id, Instructor.is_active.is_(True)).scalar_subquery().label("active_instructors"),
        select(func.count(Vehicle.id)).where(Vehicle.school_id == school_id).scalar_subquery().label("total_vehicles"),
        select(func.count(Vehicle.id)).where(Vehicle.school_id == school_id, Vehicle.status == VehicleStatus.ACTIVE.value).scalar_subquery().label("active_vehicles"),
        select(func.count(Booking.id)).where(Booking.school_id == school_id, Booking.scheduled_start >= now, Booking.status.in_((BookingStatus.SCHEDULED.value, BookingStatus.CONFIRMED.value))).scalar_subquery().label("upcoming_bookings"),
        select(func.count(Booking.id)).where(Booking.school_id == school_id, Booking.status == BookingStatus.COMPLETED.value, Booking.scheduled_start >= month_start).scalar_subquery().label("completed_bookings_this_month"),
        select(func.coalesce(func.sum(Payment.amount), Decimal("0.00"))).where(Payment.school_id == school_id, Payment.status == PaymentStatus.COMPLETED.value).scalar_subquery().label("gross_revenue"),
        select(func.coalesce(func.sum(Payment.amount), Decimal("0.00"))).where(Payment.school_id == school_id, Payment.status == PaymentStatus.COMPLETED.value, Payment.paid_at >= month_start).scalar_subquery().label("gross_revenue_month"),
        select(func.coalesce(func.sum(PaymentAdjustment.amount), Decimal("0.00"))).where(PaymentAdjustment.school_id == school_id, PaymentAdjustment.adjustment_type.in_(("refund", "reversal"))).scalar_subquery().label("total_adjustments"),
        select(func.coalesce(func.sum(PaymentAdjustment.amount), Decimal("0.00"))).where(PaymentAdjustment.school_id == school_id, PaymentAdjustment.adjustment_type.in_(("refund", "reversal")), PaymentAdjustment.created_at >= month_start).scalar_subquery().label("adjustments_month"),
        select(func.coalesce(func.sum(Expense.amount), Decimal("0.00"))).where(Expense.school_id == school_id, Expense.is_archived.is_(False)).scalar_subquery().label("total_expenses"),
        select(func.coalesce(func.sum(Expense.amount), Decimal("0.00"))).where(Expense.school_id == school_id, Expense.is_archived.is_(False), Expense.expense_date >= month_start_date).scalar_subquery().label("expenses_this_month"),
        select(func.coalesce(func.sum(Invoice.balance_due), Decimal("0.00"))).where(Invoice.school_id == school_id, Invoice.status.in_((InvoiceStatus.ISSUED.value, InvoiceStatus.PARTIALLY_PAID.value, InvoiceStatus.OVERDUE.value))).scalar_subquery().label("pending_balance"),
        select(func.count(LicenceApplication.id)).where(LicenceApplication.school_id == school_id, LicenceApplication.status.in_(OPEN_LICENCE_STATUSES)).scalar_subquery().label("pending_licences"),
        select(func.count(Enquiry.id)).where(Enquiry.school_id == school_id, Enquiry.is_archived.is_(False), Enquiry.status.in_(("new", "contacted", "follow_up"))).scalar_subquery().label("open_enquiries"),
        select(func.count(Enquiry.id)).where(Enquiry.school_id == school_id, Enquiry.is_archived.is_(False), Enquiry.status.in_(("new", "contacted", "follow_up")), Enquiry.follow_up_date.is_not(None), Enquiry.follow_up_date <= today).scalar_subquery().label("due_followups"),
        select(
            func.coalesce(
                func.sum(
                    case((Vehicle.insurance_expiry <= cutoff_30, 1), else_=0)
                    + case((Vehicle.puc_expiry <= cutoff_30, 1), else_=0)
                    + case((Vehicle.fitness_expiry <= cutoff_30, 1), else_=0)
                ),
                0,
            )
        ).where(Vehicle.school_id == school_id, Vehicle.status != VehicleStatus.INACTIVE.value).scalar_subquery().label("veh_exp"),
        select(func.count(Instructor.id)).where(Instructor.school_id == school_id, Instructor.is_active.is_(True), Instructor.licence_expiry.is_not(None), Instructor.licence_expiry <= cutoff_30).scalar_subquery().label("inst_exp"),
        select(func.count(LicenceApplication.id)).where(LicenceApplication.school_id == school_id, LicenceApplication.expiry_date.is_not(None), LicenceApplication.expiry_date <= cutoff_30).scalar_subquery().label("lic_exp"),
    )
    row = db.execute(kpi_stmt).mappings().one()

    total_rev = max(Decimal("0.00"), _d(row["gross_revenue"]) - _d(row["total_adjustments"]))
    rev_month = max(Decimal("0.00"), _d(row["gross_revenue_month"]) - _d(row["adjustments_month"]))
    total_exp = _d(row["total_expenses"])
    exp_month = _d(row["expenses_this_month"])
    net_balance = (total_rev - total_exp).quantize(Decimal("0.01"))

    return DashboardSummaryResponse(
        total_students=int(row["total_students"] or 0),
        active_students=int(row["active_students"] or 0),
        total_instructors=int(row["total_instructors"] or 0),
        active_instructors=int(row["active_instructors"] or 0),
        total_vehicles=int(row["total_vehicles"] or 0),
        active_vehicles=int(row["active_vehicles"] or 0),
        upcoming_bookings=int(row["upcoming_bookings"] or 0),
        completed_bookings_this_month=int(row["completed_bookings_this_month"] or 0),
        total_revenue_collected=total_rev,
        revenue_this_month=rev_month,
        total_expenses=total_exp,
        expenses_this_month=exp_month,
        net_operating_balance=net_balance,
        pending_fees_balance=_d(row["pending_balance"]),
        pending_licence_applications=int(row["pending_licences"] or 0),
        open_enquiries=int(row["open_enquiries"] or 0),
        due_followups=int(row["due_followups"] or 0),
        expiring_documents_30_days=int(row["veh_exp"] or 0) + int(row["inst_exp"] or 0) + int(row["lic_exp"] or 0),
    )


def build_revenue_report(
    db: Session,
    *,
    school_id: uuid.UUID,
    start_date: date | None = None,
    end_date: date | None = None,
) -> RevenueReportResponse:
    """Compute verified payment revenue, adjustments, expenses, and net operating balance."""
    pay_filters = [Payment.school_id == school_id, Payment.status == PaymentStatus.COMPLETED.value]
    inv_filters = [Invoice.school_id == school_id, Invoice.status != InvoiceStatus.CANCELLED.value]
    adj_filters = [
        PaymentAdjustment.school_id == school_id,
        PaymentAdjustment.adjustment_type.in_(("refund", "reversal")),
    ]
    exp_filters = [Expense.school_id == school_id, Expense.is_archived.is_(False)]

    if start_date is not None:
        start_dt = datetime.combine(start_date, time.min, tzinfo=timezone.utc)
        pay_filters.append(Payment.paid_at >= start_dt)
        inv_filters.append(Invoice.created_at >= start_dt)
        adj_filters.append(PaymentAdjustment.created_at >= start_dt)
        exp_filters.append(Expense.expense_date >= start_date)
    if end_date is not None:
        end_dt = datetime.combine(end_date, time.max, tzinfo=timezone.utc)
        pay_filters.append(Payment.paid_at <= end_dt)
        inv_filters.append(Invoice.created_at <= end_dt)
        adj_filters.append(PaymentAdjustment.created_at <= end_dt)
        exp_filters.append(Expense.expense_date <= end_date)

    # Fetch lightweight columns only
    pay_rows = db.execute(select(Payment.amount, Payment.method, Payment.paid_at).where(*pay_filters)).all()
    inv_totals = db.execute(
        select(
            func.coalesce(func.sum(Invoice.total_amount), Decimal("0.00")),
            func.coalesce(func.sum(Invoice.balance_due), Decimal("0.00")),
        ).where(*inv_filters)
    ).one()
    adj_total = _d(
        db.execute(select(func.coalesce(func.sum(PaymentAdjustment.amount), Decimal("0.00"))).where(*adj_filters)).scalar_one()
    )
    exp_total = _d(
        db.execute(select(func.coalesce(func.sum(Expense.amount), Decimal("0.00"))).where(*exp_filters)).scalar_one()
    )

    by_method: dict[str, Decimal] = defaultdict(lambda: Decimal("0.00"))
    by_month_amt: dict[str, Decimal] = defaultdict(lambda: Decimal("0.00"))
    by_month_cnt: dict[str, int] = defaultdict(int)
    total_collected = Decimal("0.00")

    for amt_raw, method, paid_at in pay_rows:
        amt = _d(amt_raw)
        total_collected += amt
        by_method[method] += amt
        period = paid_at.strftime("%Y-%m")
        by_month_amt[period] += amt
        by_month_cnt[period] += 1

    total_collected_q = total_collected.quantize(Decimal("0.01"))
    verified_revenue = max(Decimal("0.00"), (total_collected_q - adj_total).quantize(Decimal("0.01")))
    net_balance = (verified_revenue - exp_total).quantize(Decimal("0.01"))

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
        total_collected=total_collected_q,
        total_adjustments=adj_total,
        verified_revenue=verified_revenue,
        total_expenses=exp_total,
        net_operating_balance=net_balance,
        total_invoiced=_d(inv_totals[0]),
        total_outstanding=_d(inv_totals[1]),
        by_method={k: v.quantize(Decimal("0.01")) for k, v in sorted(by_method.items())},
        by_month=monthly_items,
    )


def build_instructor_utilization(
    db: Session,
    *,
    school_id: uuid.UUID,
) -> list[InstructorUtilizationItem]:
    """Compute booking counts and average rating per instructor using SQL GROUP BY."""
    instructors = db.execute(
        select(Instructor.id, Instructor.full_name)
        .where(Instructor.school_id == school_id)
        .order_by(Instructor.full_name.asc())
    ).all()

    agg_rows = db.execute(
        select(
            Booking.instructor_id,
            func.count(Booking.id).label("total"),
            func.sum(case((Booking.status == BookingStatus.COMPLETED.value, 1), else_=0)).label("completed"),
            func.sum(case((Booking.status == BookingStatus.CANCELLED.value, 1), else_=0)).label("cancelled"),
            func.avg(Booking.rating).label("avg_rating"),
        )
        .where(Booking.school_id == school_id)
        .group_by(Booking.instructor_id)
    ).all()
    stats_map = {r.instructor_id: r for r in agg_rows}

    results: list[InstructorUtilizationItem] = []
    for inst_id, inst_name in instructors:
        st = stats_map.get(inst_id)
        avg = round(float(st.avg_rating), 2) if st and st.avg_rating is not None else None
        results.append(
            InstructorUtilizationItem(
                instructor_id=inst_id,
                instructor_name=inst_name,
                total_bookings=int(st.total) if st else 0,
                completed_lessons=int(st.completed or 0) if st else 0,
                cancelled_bookings=int(st.cancelled or 0) if st else 0,
                average_rating=avg,
            )
        )
    return results
