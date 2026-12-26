"""Authoritative owner revenue calculation engine strictly from actual Payment records.

Business Rules Enforced:
  - Only `status == 'completed'` Payment rows count as collected revenue.
  - `pending` and `failed` transactions are strictly excluded from revenue totals.
  - Refunds/reversals subtract from net revenue using `PaymentAdjustment(refund|reversal)`
    plus any `Payment(status='refunded')` row NOT already covered by an adjustment,
    preventing double-counting.
  - Transactions are deduplicated by unique `Payment.id`.
  - Booking amounts are never treated as revenue unless a completed Payment exists.
  - Every query is strictly scoped to the verified `school_id`.
"""

from __future__ import annotations

import uuid
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.base import PaymentStatus
from app.models.course import Course
from app.models.payment import Invoice, Payment
from app.models.payment_adjustment import PaymentAdjustment
from app.models.student import Enrollment, Student
from app.schemas.owner import (
    CourseRevenueItem,
    OwnerRevenueSummaryResponse,
    OwnerTransactionItem,
    RevenueBucketItem,
    StatusAmountSummary,
)

ZERO = Decimal("0.00")


def _d(val: object) -> Decimal:
    return Decimal(str(val or "0")).quantize(Decimal("0.01"))


def _ensure_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


def _load_payment_context(
    db: Session,
    *,
    school_id: uuid.UUID,
    start_date: date | None = None,
    end_date: date | None = None,
) -> tuple[
    list[Payment],
    dict[uuid.UUID, Decimal],
    dict[uuid.UUID, Student],
    dict[uuid.UUID, Invoice],
    dict[uuid.UUID, str],
]:
    """Load deduplicated Payment rows, refund adjustments, student/invoice/course maps."""
    pay_stmt = select(Payment).where(Payment.school_id == school_id)
    rows = db.execute(pay_stmt.order_by(Payment.paid_at.desc(), Payment.id)).scalars().all()

    # Deduplicate by Payment.id and apply date filter in UTC calendar date safely (works on PG & SQLite).
    seen_ids: set[uuid.UUID] = set()
    payments: list[Payment] = []
    for p in rows:
        if p.id in seen_ids:
            continue
        p_date = _ensure_utc(p.paid_at).date()
        if start_date and p_date < start_date:
            continue
        if end_date and p_date > end_date:
            continue
        seen_ids.add(p.id)
        payments.append(p)

    # Load refund/reversal adjustments for this school.
    adj_rows = db.execute(
        select(PaymentAdjustment).where(
            PaymentAdjustment.school_id == school_id,
            PaymentAdjustment.adjustment_type.in_(("refund", "reversal")),
        )
    ).scalars().all()
    adj_by_payment: dict[uuid.UUID, Decimal] = defaultdict(lambda: ZERO)
    for adj in adj_rows:
        adj_by_payment[adj.payment_id] += _d(adj.amount)

    student_ids = {p.student_id for p in payments}
    invoice_ids = {p.invoice_id for p in payments if p.invoice_id is not None}

    students = (
        {
            s.id: s
            for s in db.execute(
                select(Student).where(Student.school_id == school_id, Student.id.in_(student_ids))
            ).scalars().all()
        }
        if student_ids
        else {}
    )
    invoices = (
        {
            inv.id: inv
            for inv in db.execute(
                select(Invoice).where(Invoice.school_id == school_id, Invoice.id.in_(invoice_ids))
            ).scalars().all()
        }
        if invoice_ids
        else {}
    )

    enr_ids = {inv.enrollment_id for inv in invoices.values() if inv.enrollment_id is not None}
    enrollments = (
        {
            e.id: e
            for e in db.execute(
                select(Enrollment).where(Enrollment.school_id == school_id, Enrollment.id.in_(enr_ids))
            ).scalars().all()
        }
        if enr_ids
        else {}
    )
    course_ids = {e.course_id for e in enrollments.values()}
    courses = (
        {
            c.id: c
            for c in db.execute(
                select(Course).where(Course.school_id == school_id, Course.id.in_(course_ids))
            ).scalars().all()
        }
        if course_ids
        else {}
    )

    course_name_by_invoice: dict[uuid.UUID, str] = {}
    for inv in invoices.values():
        if inv.enrollment_id and inv.enrollment_id in enrollments:
            enr = enrollments[inv.enrollment_id]
            if enr.course_id in courses:
                course_name_by_invoice[inv.id] = courses[enr.course_id].name

    return payments, adj_by_payment, students, invoices, course_name_by_invoice


def to_transaction_item(
    p: Payment,
    adj_by_payment: dict[uuid.UUID, Decimal],
    students: dict[uuid.UUID, Student],
    invoices: dict[uuid.UUID, Invoice],
    course_name_by_invoice: dict[uuid.UUID, str],
) -> OwnerTransactionItem:
    inv = invoices.get(p.invoice_id) if p.invoice_id else None
    stu = students.get(p.student_id)
    refunded = adj_by_payment.get(p.id, ZERO)
    if p.status == PaymentStatus.REFUNDED.value and refunded == ZERO:
        refunded = _d(p.amount)
    return OwnerTransactionItem(
        id=p.id,
        receipt_number=p.receipt_number,
        student_id=p.student_id,
        student_name=stu.full_name if stu else None,
        invoice_id=p.invoice_id,
        invoice_number=inv.invoice_number if inv else None,
        course_name=course_name_by_invoice.get(p.invoice_id) if p.invoice_id else None,
        amount=_d(p.amount),
        refunded_amount=refunded,
        method=p.method,
        status=p.status,
        transaction_reference=p.transaction_reference,
        paid_at=_ensure_utc(p.paid_at),
    )


def build_owner_revenue_summary(
    db: Session,
    *,
    school_id: uuid.UUID,
    start_date: date | None = None,
    end_date: date | None = None,
    recent_limit: int = 10,
) -> OwnerRevenueSummaryResponse:
    payments, adj_by_payment, students, invoices, course_name_by_inv = _load_payment_context(
        db, school_id=school_id, start_date=start_date, end_date=end_date
    )
    now_date = datetime.now(timezone.utc).date()
    week_start = now_date - timedelta(days=6)
    month_start = date(now_date.year, now_date.month, 1)
    year_start = date(now_date.year, 1, 1)

    completed_cnt = 0
    completed_amt = ZERO
    pending_cnt = 0
    pending_amt = ZERO
    failed_cnt = 0
    failed_amt = ZERO
    refunded_cnt = 0
    refunded_amt = ZERO

    daily_rev = ZERO
    weekly_rev = ZERO
    monthly_rev = ZERO
    yearly_rev = ZERO

    by_method: dict[str, Decimal] = defaultdict(lambda: ZERO)
    by_course: dict[str, tuple[uuid.UUID | None, Decimal, int]] = {}

    for p in payments:
        amt = _d(p.amount)
        p_date = _ensure_utc(p.paid_at).date()
        adj_refund = adj_by_payment.get(p.id, ZERO)

        if p.status == PaymentStatus.COMPLETED.value:
            completed_cnt += 1
            completed_amt += amt
            net_item = max(ZERO, (amt - adj_refund).quantize(Decimal("0.01")))
            if adj_refund > ZERO:
                refunded_cnt += 1
                refunded_amt += adj_refund
            if p_date == now_date:
                daily_rev += net_item
            if p_date >= week_start:
                weekly_rev += net_item
            if p_date >= month_start:
                monthly_rev += net_item
            if p_date >= year_start:
                yearly_rev += net_item
            by_method[p.method] += amt

            c_name = course_name_by_inv.get(p.invoice_id) if p.invoice_id else None
            label = c_name or "Unlinked / General"
            prev_cid, prev_amt, prev_cnt = by_course.get(label, (None, ZERO, 0))
            by_course[label] = (prev_cid, prev_amt + amt, prev_cnt + 1)

        elif p.status == PaymentStatus.PENDING.value:
            pending_cnt += 1
            pending_amt += amt

        elif p.status == PaymentStatus.FAILED.value:
            failed_cnt += 1
            failed_amt += amt

        elif p.status == PaymentStatus.REFUNDED.value:
            # Avoid double-counting refunds if an adjustment row already recorded it.
            eff_refund = adj_refund if adj_refund > ZERO else amt
            refunded_cnt += 1
            refunded_amt += eff_refund

    net_revenue = max(ZERO, (completed_amt - refunded_amt).quantize(Decimal("0.01")))
    recent = [
        to_transaction_item(p, adj_by_payment, students, invoices, course_name_by_inv)
        for p in payments[:recent_limit]
    ]

    return OwnerRevenueSummaryResponse(
        start_date=start_date,
        end_date=end_date,
        total_revenue=completed_amt,
        net_revenue=net_revenue,
        total_successful_payments=StatusAmountSummary(count=completed_cnt, amount=completed_amt),
        pending_payments=StatusAmountSummary(count=pending_cnt, amount=pending_amt),
        failed_payments=StatusAmountSummary(count=failed_cnt, amount=failed_amt),
        refunded_payments=StatusAmountSummary(count=refunded_cnt, amount=refunded_amt),
        daily_revenue=daily_rev,
        weekly_revenue=weekly_rev,
        monthly_revenue=monthly_rev,
        yearly_revenue=yearly_rev,
        by_course=[
            CourseRevenueItem(course_id=cid, course_name=name, amount=amt, payment_count=cnt)
            for name, (cid, amt, cnt) in sorted(by_course.items(), key=lambda x: x[1][1], reverse=True)
        ],
        by_method=dict(sorted(by_method.items())),
        recent_transactions=recent,
    )


def build_owner_revenue_series(
    db: Session,
    *,
    school_id: uuid.UUID,
    granularity: str,
    start_date: date | None = None,
    end_date: date | None = None,
) -> list[RevenueBucketItem]:
    """Return sorted daily (`YYYY-MM-DD`) or monthly (`YYYY-MM`) net revenue series."""
    payments, adj_by_payment, _, _, _ = _load_payment_context(
        db, school_id=school_id, start_date=start_date, end_date=end_date
    )
    buckets: dict[str, list[object]] = {}
    fmt = "%Y-%m-%d" if granularity == "daily" else "%Y-%m"

    for p in payments:
        period = _ensure_utc(p.paid_at).strftime(fmt)
        amt = _d(p.amount)
        adj_refund = adj_by_payment.get(p.id, ZERO)
        gross, refunded, cnt = buckets.get(period, [ZERO, ZERO, 0])

        if p.status == PaymentStatus.COMPLETED.value:
            gross = gross + amt  # type: ignore[operator]
            refunded = refunded + adj_refund  # type: ignore[operator]
            cnt = int(cnt) + 1  # type: ignore[arg-type]
        elif p.status == PaymentStatus.REFUNDED.value:
            eff_refund = adj_refund if adj_refund > ZERO else amt
            refunded = refunded + eff_refund  # type: ignore[operator]
        else:
            continue

        buckets[period] = [gross, refunded, cnt]

    return [
        RevenueBucketItem(
            period=period,
            gross_revenue=vals[0],  # type: ignore[arg-type]
            refunded_amount=vals[1],  # type: ignore[arg-type]
            net_revenue=max(ZERO, (vals[0] - vals[1]).quantize(Decimal("0.01"))),  # type: ignore[operator]
            payment_count=int(vals[2]),  # type: ignore[arg-type]
        )
        for period, vals in sorted(buckets.items())
    ]


def list_owner_transactions(
    db: Session,
    *,
    school_id: uuid.UUID,
    start_date: date | None = None,
    end_date: date | None = None,
    status_filter: str | None = None,
    method_filter: str | None = None,
    offset: int = 0,
    limit: int = 20,
) -> tuple[list[OwnerTransactionItem], int]:
    payments, adj_by_payment, students, invoices, course_name_by_inv = _load_payment_context(
        db, school_id=school_id, start_date=start_date, end_date=end_date
    )
    filtered = [
        p
        for p in payments
        if (not status_filter or p.status == status_filter)
        and (not method_filter or p.method == method_filter)
    ]
    total = len(filtered)
    page_rows = filtered[offset : offset + limit]
    return [
        to_transaction_item(p, adj_by_payment, students, invoices, course_name_by_inv)
        for p in page_rows
    ], total

