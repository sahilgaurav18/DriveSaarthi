"""Owner-based management, instructor/student oversight, and revenue endpoints (`/api/v1/owners`)."""

from __future__ import annotations

import uuid
from collections import defaultdict
from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import (
    PaginationParams,
    SchoolContext,
    build_paginated,
    get_current_owner_profile,
    get_owner_school_context,
    get_pagination,
)
from app.core.database import get_db
from app.models.base import (
    BookingStatus,
    InvoiceStatus,
    PaymentStatus,
    StudentStatus,
    UserRole,
)
from app.models.booking import Booking
from app.models.course import Course
from app.models.expense import Expense
from app.models.instructor import Instructor
from app.models.owner import Owner
from app.models.payment import Invoice, Payment
from app.models.payment_adjustment import PaymentAdjustment
from app.models.progress import LessonProgress
from app.models.school import School, SchoolMember
from app.models.student import Enrollment, Student
from app.schemas.common import PaginatedResponse
from app.schemas.owner import (
    OwnerDashboardResponse,
    OwnerInstructorBookingItem,
    OwnerInstructorDetailResponse,
    OwnerInstructorListItem,
    OwnerProfileRead,
    OwnerProfileUpdate,
    OwnerRevenueSummaryResponse,
    OwnerSchoolSummary,
    OwnerStudentDetailResponse,
    OwnerStudentEnrollmentItem,
    OwnerStudentListItem,
    OwnerStudentProgressItem,
    OwnerTransactionItem,
    RevenueBucketItem,
)
from app.services.owner_revenue import (
    _load_payment_context,
    build_owner_revenue_series,
    build_owner_revenue_summary,
    list_owner_transactions,
    to_transaction_item,
)

router = APIRouter(prefix="/owners", tags=["Owners"])

ZERO = Decimal("0.00")


def _d(val: object) -> Decimal:
    return Decimal(str(val or "0")).quantize(Decimal("0.01"))


def _owner_schools(db: Session, owner: Owner, user_id: uuid.UUID | None = None) -> list[School]:
    """Return active driving schools owned by this Owner (supports multi-school ownership)."""
    conditions = [School.owner_id == owner.id]
    if user_id is not None:
        owned_member_school_ids = select(SchoolMember.school_id).where(
            SchoolMember.user_id == user_id,
            SchoolMember.role == UserRole.SCHOOL_OWNER.value,
            SchoolMember.is_active.is_(True),
        )
        conditions.append(School.id.in_(owned_member_school_ids))
    return list(
        db.execute(
            select(School).where(or_(*conditions)).order_by(School.created_at)
        ).scalars().all()
    )


def _to_owner_profile_read(db: Session, owner: Owner, user_id: uuid.UUID | None = None) -> OwnerProfileRead:
    schools = _owner_schools(db, owner, user_id=user_id)
    return OwnerProfileRead(
        id=owner.id,
        user_id=owner.user_id,
        full_name=owner.full_name,
        email=owner.email,
        phone=owner.phone,
        address=owner.address,
        business_name=owner.business_name,
        business_address=owner.business_address,
        business_phone=owner.business_phone,
        is_active=owner.is_active,
        created_at=owner.created_at,
        updated_at=owner.updated_at,
        role=UserRole.SCHOOL_OWNER.value,
        schools=[OwnerSchoolSummary.model_validate(s) for s in schools],
    )


@router.get(
    "/me",
    response_model=OwnerProfileRead,
    summary="Get authenticated owner's profile from `public.owner` and owned schools",
)
def get_my_owner_profile(
    owner: Annotated[Owner, Depends(get_current_owner_profile)],
    db: Annotated[Session, Depends(get_db)],
) -> OwnerProfileRead:
    return _to_owner_profile_read(db, owner)


@router.patch(
    "/me",
    response_model=OwnerProfileRead,
    summary="Update authenticated owner's self-editable profile fields",
)
def update_my_owner_profile(
    payload: OwnerProfileUpdate,
    owner: Annotated[Owner, Depends(get_current_owner_profile)],
    db: Annotated[Session, Depends(get_db)],
) -> OwnerProfileRead:
    # OwnerProfileUpdate strictly excludes role, user_id, email, is_active, and id.
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if isinstance(value, str):
            value = value.strip()
        setattr(owner, field, value)
    db.commit()
    db.refresh(owner)
    return _to_owner_profile_read(db, owner)


@router.get(
    "/dashboard",
    response_model=OwnerDashboardResponse,
    summary="Get owner dashboard KPIs, revenue, and recent transactions for the active school",
)
def get_owner_dashboard(
    owner_ctx: Annotated[tuple[Owner, SchoolContext], Depends(get_owner_school_context)],
    db: Annotated[Session, Depends(get_db)],
) -> OwnerDashboardResponse:
    owner, ctx = owner_ctx
    sid = ctx.school_id
    now = datetime.now(timezone.utc)
    month_start = datetime(now.year, now.month, 1, tzinfo=timezone.utc)

    # Execute all dashboard counts in a single DB round-trip (eliminates 7 extra RTTs).
    counts = db.execute(
        select(
            select(func.count(Instructor.id))
            .where(Instructor.school_id == sid)
            .scalar_subquery()
            .label("total_instructors"),
            select(func.count(Instructor.id))
            .where(Instructor.school_id == sid, Instructor.is_active.is_(True))
            .scalar_subquery()
            .label("active_instructors"),
            select(func.count(Student.id))
            .where(Student.school_id == sid)
            .scalar_subquery()
            .label("total_students"),
            select(func.count(Student.id))
            .where(Student.school_id == sid, Student.status == StudentStatus.ACTIVE.value)
            .scalar_subquery()
            .label("active_students"),
            select(func.count(Booking.id))
            .where(Booking.school_id == sid)
            .scalar_subquery()
            .label("total_bookings"),
            select(func.count(Booking.id))
            .where(
                Booking.school_id == sid,
                Booking.scheduled_start >= now,
                Booking.status.in_((BookingStatus.SCHEDULED.value, BookingStatus.CONFIRMED.value)),
            )
            .scalar_subquery()
            .label("upcoming_bookings"),
            select(func.count(Booking.id))
            .where(
                Booking.school_id == sid,
                Booking.status == BookingStatus.COMPLETED.value,
                Booking.scheduled_start >= month_start,
            )
            .scalar_subquery()
            .label("completed_month"),
            select(func.coalesce(func.sum(Expense.amount), ZERO))
            .where(Expense.school_id == sid, Expense.is_archived.is_(False))
            .scalar_subquery()
            .label("total_expenses"),
        )
    ).one()
    total_instructors = counts.total_instructors or 0
    active_instructors = counts.active_instructors or 0
    total_students = counts.total_students or 0
    active_students = counts.active_students or 0
    total_bookings = counts.total_bookings or 0
    upcoming_bookings = counts.upcoming_bookings or 0
    completed_month = counts.completed_month or 0
    total_expenses = _d(counts.total_expenses)

    rev = build_owner_revenue_summary(db, school_id=sid, recent_limit=8)

    return OwnerDashboardResponse(
        owner=_to_owner_profile_read(db, owner, user_id=ctx.user.id),
        school=OwnerSchoolSummary.model_validate(ctx.school),
        total_instructors=int(total_instructors),
        active_instructors=int(active_instructors),
        total_students=int(total_students),
        active_students=int(active_students),
        total_bookings=int(total_bookings),
        upcoming_bookings=int(upcoming_bookings),
        completed_bookings_this_month=int(completed_month),
        total_collected_revenue=rev.total_revenue,
        monthly_revenue=rev.monthly_revenue,
        total_expenses=total_expenses,
        net_revenue=rev.net_revenue,
        pending_payments_amount=rev.pending_payments.amount,
        failed_payments_count=rev.failed_payments.count,
        refunded_amount=rev.refunded_payments.amount,
        recent_transactions=rev.recent_transactions,
    )


@router.get(
    "/instructors",
    response_model=PaginatedResponse[OwnerInstructorListItem],
    summary="List instructors belonging strictly to the owner's active school",
)
def list_owner_instructors(
    owner_ctx: Annotated[tuple[Owner, SchoolContext], Depends(get_owner_school_context)],
    pagination: Annotated[PaginationParams, Depends(get_pagination)],
    db: Annotated[Session, Depends(get_db)],
    search: str | None = Query(default=None, max_length=120),
    is_active: bool | None = Query(default=None),
) -> dict:
    _, ctx = owner_ctx
    sid = ctx.school_id
    stmt = select(Instructor).where(Instructor.school_id == sid)
    if is_active is not None:
        stmt = stmt.where(Instructor.is_active.is_(is_active))
    if search and search.strip():
        pat = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Instructor.full_name.ilike(pat),
                Instructor.email.ilike(pat),
                Instructor.phone.ilike(pat),
                Instructor.employee_code.ilike(pat),
            )
        )

    total = db.execute(select(func.count()).select_from(stmt.subquery())).scalar_one()
    rows = db.execute(stmt.order_by(Instructor.full_name).offset(pagination.offset).limit(pagination.page_size)).scalars().all()

    inst_ids = [r.id for r in rows]
    now = datetime.now(timezone.utc)
    total_bkg_map: dict[uuid.UUID, int] = defaultdict(int)
    upcoming_bkg_map: dict[uuid.UUID, int] = defaultdict(int)
    if inst_ids:
        for b_inst_id, b_start, b_status in db.execute(
            select(Booking.instructor_id, Booking.scheduled_start, Booking.status).where(
                Booking.school_id == sid,
                Booking.instructor_id.in_(inst_ids),
            )
        ).all():
            total_bkg_map[b_inst_id] += 1
            b_dt = b_start if b_start.tzinfo is not None else b_start.replace(tzinfo=timezone.utc)
            if b_dt >= now and b_status in (BookingStatus.SCHEDULED.value, BookingStatus.CONFIRMED.value):
                upcoming_bkg_map[b_inst_id] += 1

    items = [
        OwnerInstructorListItem(
            id=i.id,
            employee_code=i.employee_code,
            full_name=i.full_name,
            email=i.email,
            phone=i.phone,
            licence_number=i.licence_number,
            licence_expiry=i.licence_expiry,
            assigned_courses=list(i.specializations or []),
            availability=i.working_hours,
            hourly_rate=_d(i.hourly_rate),
            max_daily_lessons=i.max_daily_lessons,
            is_active=i.is_active,
            total_bookings=total_bkg_map[i.id],
            upcoming_bookings=upcoming_bkg_map[i.id],
        )
        for i in rows
    ]
    return build_paginated(items, int(total), pagination)


@router.get(
    "/instructors/{instructor_id}",
    response_model=OwnerInstructorDetailResponse,
    summary="Get details and booking history for an instructor in the owner's school",
)
def get_owner_instructor_detail(
    instructor_id: uuid.UUID,
    owner_ctx: Annotated[tuple[Owner, SchoolContext], Depends(get_owner_school_context)],
    db: Annotated[Session, Depends(get_db)],
) -> OwnerInstructorDetailResponse:
    _, ctx = owner_ctx
    sid = ctx.school_id
    inst = db.execute(
        select(Instructor).where(Instructor.id == instructor_id, Instructor.school_id == sid)
    ).scalar_one_or_none()
    if inst is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Instructor not found.")

    bookings = db.execute(
        select(Booking)
        .where(Booking.school_id == sid, Booking.instructor_id == inst.id)
        .order_by(Booking.scheduled_start.desc())
        .limit(20)
    ).scalars().all()
    stu_ids = {b.student_id for b in bookings}
    stu_map = (
        {
            s.id: s.full_name
            for s in db.execute(select(Student).where(Student.school_id == sid, Student.id.in_(stu_ids))).scalars().all()
        }
        if stu_ids
        else {}
    )
    now = datetime.now(timezone.utc)
    upcoming_cnt = sum(
        1
        for b in bookings
        if (b.scheduled_start if b.scheduled_start.tzinfo is not None else b.scheduled_start.replace(tzinfo=timezone.utc)) >= now
        and b.status in (BookingStatus.SCHEDULED.value, BookingStatus.CONFIRMED.value)
    )
    return OwnerInstructorDetailResponse(
        id=inst.id,
        employee_code=inst.employee_code,
        full_name=inst.full_name,
        email=inst.email,
        phone=inst.phone,
        licence_number=inst.licence_number,
        licence_expiry=inst.licence_expiry,
        assigned_courses=list(inst.specializations or []),
        availability=inst.working_hours,
        hourly_rate=_d(inst.hourly_rate),
        max_daily_lessons=inst.max_daily_lessons,
        is_active=inst.is_active,
        total_bookings=len(bookings),
        upcoming_bookings=upcoming_cnt,
        recent_bookings=[
            OwnerInstructorBookingItem(
                id=b.id,
                student_id=b.student_id,
                student_name=stu_map.get(b.student_id),
                lesson_number=b.lesson_number,
                scheduled_start=b.scheduled_start,
                scheduled_end=b.scheduled_end,
                status=b.status,
                pickup_location=b.pickup_location,
            )
            for b in bookings
        ],
    )


@router.get(
    "/students",
    response_model=PaginatedResponse[OwnerStudentListItem],
    summary="List students belonging strictly to the owner's active school",
)
def list_owner_students(
    owner_ctx: Annotated[tuple[Owner, SchoolContext], Depends(get_owner_school_context)],
    pagination: Annotated[PaginationParams, Depends(get_pagination)],
    db: Annotated[Session, Depends(get_db)],
    search: str | None = Query(default=None, max_length=120),
    status_filter: str | None = Query(default=None, alias="status", max_length=30),
) -> dict:
    _, ctx = owner_ctx
    sid = ctx.school_id
    stmt = select(Student).where(Student.school_id == sid)
    if status_filter:
        stmt = stmt.where(Student.status == status_filter)
    if search and search.strip():
        pat = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Student.full_name.ilike(pat),
                Student.email.ilike(pat),
                Student.phone.ilike(pat),
                Student.admission_number.ilike(pat),
            )
        )

    total = db.execute(select(func.count()).select_from(stmt.subquery())).scalar_one()
    rows = db.execute(stmt.order_by(Student.admission_date.desc(), Student.full_name).offset(pagination.offset).limit(pagination.page_size)).scalars().all()
    stu_ids = [r.id for r in rows]

    enr_by_stu: dict[uuid.UUID, Enrollment] = {}
    course_names: dict[uuid.UUID, str] = {}
    inst_names: dict[uuid.UUID, str] = {}
    paid_by_stu: dict[uuid.UUID, Decimal] = defaultdict(lambda: ZERO)
    due_by_stu: dict[uuid.UUID, Decimal] = defaultdict(lambda: ZERO)
    bkg_cnt_by_stu: dict[uuid.UUID, int] = defaultdict(int)

    if stu_ids:
        enrs = db.execute(
            select(Enrollment).where(Enrollment.school_id == sid, Enrollment.student_id.in_(stu_ids))
        ).scalars().all()
        for e in enrs:
            if e.student_id not in enr_by_stu or e.status == "active":
                enr_by_stu[e.student_id] = e
        c_ids = {e.course_id for e in enrs}
        i_ids = {e.assigned_instructor_id for e in enrs if e.assigned_instructor_id}
        if c_ids:
            course_names = {c.id: c.name for c in db.execute(select(Course).where(Course.school_id == sid, Course.id.in_(c_ids))).scalars().all()}
        if i_ids:
            inst_names = {i.id: i.full_name for i in db.execute(select(Instructor).where(Instructor.school_id == sid, Instructor.id.in_(i_ids))).scalars().all()}

        for p_stu, p_amt in db.execute(
            select(Payment.student_id, Payment.amount).where(
                Payment.school_id == sid,
                Payment.student_id.in_(stu_ids),
                Payment.status == PaymentStatus.COMPLETED.value,
            )
        ).all():
            paid_by_stu[p_stu] += _d(p_amt)

        for inv_stu, inv_due in db.execute(
            select(Invoice.student_id, Invoice.balance_due).where(
                Invoice.school_id == sid,
                Invoice.student_id.in_(stu_ids),
                Invoice.status.in_((InvoiceStatus.ISSUED.value, InvoiceStatus.PARTIALLY_PAID.value, InvoiceStatus.OVERDUE.value)),
            )
        ).all():
            due_by_stu[inv_stu] += _d(inv_due)

        for b_stu, cnt in db.execute(
            select(Booking.student_id, func.count(Booking.id))
            .where(Booking.school_id == sid, Booking.student_id.in_(stu_ids))
            .group_by(Booking.student_id)
        ).all():
            bkg_cnt_by_stu[b_stu] = int(cnt)

    items = []
    for s in rows:
        enr = enr_by_stu.get(s.id)
        items.append(
            OwnerStudentListItem(
                id=s.id,
                admission_number=s.admission_number,
                full_name=s.full_name,
                email=s.email,
                phone=s.phone,
                status=s.status,
                admission_date=s.admission_date,
                course_name=course_names.get(enr.course_id) if enr else None,
                assigned_instructor_id=enr.assigned_instructor_id if enr else None,
                assigned_instructor_name=inst_names.get(enr.assigned_instructor_id) if enr and enr.assigned_instructor_id else None,
                total_paid=paid_by_stu[s.id],
                pending_balance=due_by_stu[s.id],
                total_bookings=bkg_cnt_by_stu[s.id],
            )
        )
    return build_paginated(items, int(total), pagination)


@router.get(
    "/students/{student_id}",
    response_model=OwnerStudentDetailResponse,
    summary="Get complete student details, enrollments, progress, payments, and bookings",
)
def get_owner_student_detail(
    student_id: uuid.UUID,
    owner_ctx: Annotated[tuple[Owner, SchoolContext], Depends(get_owner_school_context)],
    db: Annotated[Session, Depends(get_db)],
) -> OwnerStudentDetailResponse:
    _, ctx = owner_ctx
    sid = ctx.school_id
    stu = db.execute(
        select(Student).where(Student.id == student_id, Student.school_id == sid)
    ).scalar_one_or_none()
    if stu is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")

    enrs = db.execute(select(Enrollment).where(Enrollment.school_id == sid, Enrollment.student_id == stu.id)).scalars().all()
    c_ids = {e.course_id for e in enrs}
    i_ids = {e.assigned_instructor_id for e in enrs if e.assigned_instructor_id}
    course_names = {c.id: c.name for c in db.execute(select(Course).where(Course.school_id == sid, Course.id.in_(c_ids))).scalars().all()} if c_ids else {}
    inst_names = {i.id: i.full_name for i in db.execute(select(Instructor).where(Instructor.school_id == sid, Instructor.id.in_(i_ids))).scalars().all()} if i_ids else {}

    progress_rows = db.execute(
        select(LessonProgress)
        .where(LessonProgress.school_id == sid, LessonProgress.student_id == stu.id)
        .order_by(LessonProgress.evaluated_at.desc())
    ).scalars().all()
    bookings = db.execute(
        select(Booking)
        .where(Booking.school_id == sid, Booking.student_id == stu.id)
        .order_by(Booking.scheduled_start.desc())
    ).scalars().all()

    payments, adj_by_payment, students_map, invoices_map, course_by_inv = _load_payment_context(db, school_id=sid)
    stu_payments = [p for p in payments if p.student_id == stu.id]
    total_paid = sum((_d(p.amount) for p in stu_payments if p.status == PaymentStatus.COMPLETED.value), ZERO)
    pending_balance = _d(
        db.execute(
            select(func.coalesce(func.sum(Invoice.balance_due), ZERO)).where(
                Invoice.school_id == sid,
                Invoice.student_id == stu.id,
                Invoice.status.in_((InvoiceStatus.ISSUED.value, InvoiceStatus.PARTIALLY_PAID.value, InvoiceStatus.OVERDUE.value)),
            )
        ).scalar_one()
    )
    active_enr = next((e for e in enrs if e.status == "active"), enrs[0] if enrs else None)

    return OwnerStudentDetailResponse(
        id=stu.id,
        admission_number=stu.admission_number,
        full_name=stu.full_name,
        email=stu.email,
        phone=stu.phone,
        status=stu.status,
        admission_date=stu.admission_date,
        course_name=course_names.get(active_enr.course_id) if active_enr else None,
        assigned_instructor_id=active_enr.assigned_instructor_id if active_enr else None,
        assigned_instructor_name=inst_names.get(active_enr.assigned_instructor_id) if active_enr and active_enr.assigned_instructor_id else None,
        total_paid=total_paid,
        pending_balance=pending_balance,
        total_bookings=len(bookings),
        address=stu.address,
        city=stu.city,
        state=stu.state,
        date_of_birth=stu.date_of_birth,
        enrollments=[
            OwnerStudentEnrollmentItem(
                id=e.id,
                course_id=e.course_id,
                course_name=course_names.get(e.course_id),
                assigned_instructor_id=e.assigned_instructor_id,
                assigned_instructor_name=inst_names.get(e.assigned_instructor_id) if e.assigned_instructor_id else None,
                agreed_fee=_d(e.agreed_fee),
                discount_amount=_d(e.discount_amount),
                completed_lessons=e.completed_lessons,
                status=e.status,
                start_date=e.start_date,
            )
            for e in enrs
        ],
        progress=[
            OwnerStudentProgressItem(
                id=pr.id,
                skill_area=pr.skill_area,
                score=pr.score,
                status=pr.status,
                instructor_remarks=pr.instructor_remarks,
                evaluated_at=pr.evaluated_at,
            )
            for pr in progress_rows
        ],
        payments=[
            to_transaction_item(p, adj_by_payment, students_map, invoices_map, course_by_inv)
            for p in stu_payments
        ],
        bookings=[
            OwnerInstructorBookingItem(
                id=b.id,
                student_id=b.student_id,
                student_name=stu.full_name,
                lesson_number=b.lesson_number,
                scheduled_start=b.scheduled_start,
                scheduled_end=b.scheduled_end,
                status=b.status,
                pickup_location=b.pickup_location,
            )
            for b in bookings
        ],
    )


@router.get(
    "/revenue/summary",
    response_model=OwnerRevenueSummaryResponse,
    summary="Get authoritative owner revenue summary (completed only, refunds subtracted)",
)
def get_owner_revenue_summary(
    owner_ctx: Annotated[tuple[Owner, SchoolContext], Depends(get_owner_school_context)],
    db: Annotated[Session, Depends(get_db)],
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
) -> OwnerRevenueSummaryResponse:
    _, ctx = owner_ctx
    return build_owner_revenue_summary(db, school_id=ctx.school_id, start_date=start_date, end_date=end_date)


@router.get(
    "/revenue/daily",
    response_model=list[RevenueBucketItem],
    summary="Get daily net revenue time series for the owner's active school",
)
def get_owner_revenue_daily(
    owner_ctx: Annotated[tuple[Owner, SchoolContext], Depends(get_owner_school_context)],
    db: Annotated[Session, Depends(get_db)],
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
) -> list[RevenueBucketItem]:
    _, ctx = owner_ctx
    return build_owner_revenue_series(db, school_id=ctx.school_id, granularity="daily", start_date=start_date, end_date=end_date)


@router.get(
    "/revenue/monthly",
    response_model=list[RevenueBucketItem],
    summary="Get monthly net revenue time series for the owner's active school",
)
def get_owner_revenue_monthly(
    owner_ctx: Annotated[tuple[Owner, SchoolContext], Depends(get_owner_school_context)],
    db: Annotated[Session, Depends(get_db)],
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
) -> list[RevenueBucketItem]:
    _, ctx = owner_ctx
    return build_owner_revenue_series(db, school_id=ctx.school_id, granularity="monthly", start_date=start_date, end_date=end_date)


@router.get(
    "/revenue/transactions",
    response_model=PaginatedResponse[OwnerTransactionItem],
    summary="Get paginated payment transactions for the owner's active school",
)
def get_owner_revenue_transactions(
    owner_ctx: Annotated[tuple[Owner, SchoolContext], Depends(get_owner_school_context)],
    pagination: Annotated[PaginationParams, Depends(get_pagination)],
    db: Annotated[Session, Depends(get_db)],
    status_filter: str | None = Query(default=None, alias="status", max_length=30),
    method_filter: str | None = Query(default=None, alias="method", max_length=30),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
) -> dict:
    _, ctx = owner_ctx
    items, total = list_owner_transactions(
        db,
        school_id=ctx.school_id,
        start_date=start_date,
        end_date=end_date,
        status_filter=status_filter,
        method_filter=method_filter,
        offset=pagination.offset,
        limit=pagination.page_size,
    )
    return build_paginated(items, total, pagination)

