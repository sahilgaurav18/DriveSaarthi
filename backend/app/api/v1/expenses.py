"""School operating expense management and financial summary endpoints."""

from __future__ import annotations

import uuid
from collections import defaultdict
from datetime import date
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import (
    PaginationParams,
    SchoolContext,
    build_paginated,
    get_pagination,
    require_school_owner,
    require_school_staff,
)
from app.core.database import get_db
from app.models.base import PaymentStatus
from app.models.expense import Expense
from app.models.payment import Payment
from app.models.payment_adjustment import PaymentAdjustment
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.expense import (
    ExpenseCategory,
    ExpenseCreate,
    ExpenseRead,
    ExpenseSummaryResponse,
    ExpenseUpdate,
    MonthlyExpensePoint,
)

router = APIRouter(prefix="/expenses", tags=["Expenses"])


@router.get(
    "/summary",
    response_model=ExpenseSummaryResponse,
    summary="Monthly and category-wise expense summary with net operating balance",
)
def get_expense_summary(
    ctx: Annotated[SchoolContext, Depends(require_school_owner)],
    db: Annotated[Session, Depends(get_db)],
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
) -> ExpenseSummaryResponse:
    exp_filters = [Expense.school_id == ctx.school_id, Expense.is_archived.is_(False)]
    if start_date is not None:
        exp_filters.append(Expense.expense_date >= start_date)
    if end_date is not None:
        exp_filters.append(Expense.expense_date <= end_date)

    rows = db.execute(select(Expense.category, Expense.expense_date, Expense.amount).where(*exp_filters)).all()

    total_expenses = Decimal("0.00")
    by_category: dict[str, Decimal] = defaultdict(lambda: Decimal("0.00"))
    by_month_map: dict[str, tuple[Decimal, int]] = {}
    for cat, exp_date, amt in rows:
        dec = Decimal(str(amt)).quantize(Decimal("0.01"))
        total_expenses += dec
        by_category[cat] += dec
        period = exp_date.strftime("%Y-%m")
        prev_amt, prev_cnt = by_month_map.get(period, (Decimal("0.00"), 0))
        by_month_map[period] = (prev_amt + dec, prev_cnt + 1)

    # Verified revenue = completed payments minus refunds/reversals (never outstanding invoices!)
    pay_filters = [
        Payment.school_id == ctx.school_id,
        Payment.status == PaymentStatus.COMPLETED.value,
    ]
    if start_date is not None:
        pay_filters.append(func.date(Payment.paid_at) >= start_date)
    if end_date is not None:
        pay_filters.append(func.date(Payment.paid_at) <= end_date)

    gross_collected = db.execute(
        select(func.coalesce(func.sum(Payment.amount), Decimal("0.00"))).where(*pay_filters)
    ).scalar_one()

    adj_filters = [
        PaymentAdjustment.school_id == ctx.school_id,
        PaymentAdjustment.adjustment_type.in_(("refund", "reversal")),
    ]
    if start_date is not None:
        adj_filters.append(func.date(PaymentAdjustment.created_at) >= start_date)
    if end_date is not None:
        adj_filters.append(func.date(PaymentAdjustment.created_at) <= end_date)

    total_adjustments = db.execute(
        select(func.coalesce(func.sum(PaymentAdjustment.amount), Decimal("0.00"))).where(*adj_filters)
    ).scalar_one()

    verified_revenue = max(
        Decimal("0.00"),
        (Decimal(str(gross_collected)) - Decimal(str(total_adjustments))).quantize(Decimal("0.01")),
    )
    total_expenses_q = total_expenses.quantize(Decimal("0.01"))
    net_balance = (verified_revenue - total_expenses_q).quantize(Decimal("0.01"))

    return ExpenseSummaryResponse(
        start_date=start_date,
        end_date=end_date,
        total_expenses=total_expenses_q,
        verified_revenue=verified_revenue,
        net_operating_balance=net_balance,
        by_category={k: v.quantize(Decimal("0.01")) for k, v in sorted(by_category.items())},
        by_month=[
            MonthlyExpensePoint(period=p, amount=vals[0].quantize(Decimal("0.01")), count=vals[1])
            for p, vals in sorted(by_month_map.items())
        ],
    )


@router.get(
    "",
    response_model=PaginatedResponse[ExpenseRead],
    summary="List operating expenses with search, category/date filters, and pagination",
)
def list_expenses(
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
    pagination: Annotated[PaginationParams, Depends(get_pagination)],
    search: str | None = Query(default=None),
    category: ExpenseCategory | None = Query(default=None),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    include_archived: bool = Query(default=False),
) -> dict:
    filters = [Expense.school_id == ctx.school_id]
    if not include_archived:
        filters.append(Expense.is_archived.is_(False))
    if category is not None:
        filters.append(Expense.category == category)
    if start_date is not None:
        filters.append(Expense.expense_date >= start_date)
    if end_date is not None:
        filters.append(Expense.expense_date <= end_date)
    if search and search.strip():
        like = f"%{search.strip()}%"
        filters.append(
            or_(
                Expense.description.ilike(like),
                Expense.reference_number.ilike(like),
                Expense.notes.ilike(like),
            )
        )

    total = db.execute(select(func.count(Expense.id)).where(*filters)).scalar_one()
    rows = (
        db.execute(
            select(Expense)
            .where(*filters)
            .order_by(Expense.expense_date.desc(), Expense.created_at.desc())
            .offset(pagination.offset)
            .limit(pagination.page_size)
        )
        .scalars()
        .all()
    )
    return build_paginated([ExpenseRead.model_validate(r) for r in rows], total, pagination)


@router.post(
    "",
    response_model=ExpenseRead,
    status_code=status.HTTP_201_CREATED,
    summary="Record a new school operating expense",
)
def create_expense(
    payload: ExpenseCreate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> ExpenseRead:
    expense = Expense(
        school_id=ctx.school_id,
        category=payload.category,
        description=payload.description.strip(),
        amount=payload.amount.quantize(Decimal("0.01")),
        payment_method=payload.payment_method.value,
        expense_date=payload.expense_date,
        reference_number=payload.reference_number,
        receipt_path=payload.receipt_path,
        notes=payload.notes,
        created_by_id=ctx.user.id,
        is_archived=False,
    )
    db.add(expense)
    db.commit()
    db.refresh(expense)
    return ExpenseRead.model_validate(expense)


@router.patch(
    "/{expense_id}",
    response_model=ExpenseRead,
    summary="Update an existing operating expense",
)
def update_expense(
    expense_id: uuid.UUID,
    payload: ExpenseUpdate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> ExpenseRead:
    expense = db.execute(
        select(Expense).where(Expense.id == expense_id, Expense.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if expense is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Expense not found.")

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if field == "payment_method" and value is not None:
            setattr(expense, field, value.value if hasattr(value, "value") else value)
        elif field == "amount" and value is not None:
            setattr(expense, field, value.quantize(Decimal("0.01")))
        else:
            setattr(expense, field, value)

    db.commit()
    db.refresh(expense)
    return ExpenseRead.model_validate(expense)


@router.delete(
    "/{expense_id}",
    response_model=MessageResponse,
    summary="Archive an expense record (soft-delete preserves audit trail)",
)
def archive_expense(
    expense_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(require_school_owner)],
    db: Annotated[Session, Depends(get_db)],
) -> MessageResponse:
    expense = db.execute(
        select(Expense).where(Expense.id == expense_id, Expense.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if expense is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Expense not found.")
    expense.is_archived = True
    db.commit()
    return MessageResponse(message="Expense archived.")

