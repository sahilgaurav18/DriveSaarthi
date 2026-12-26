"""Pydantic schemas for school operating expenses and summaries."""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.base import PaymentMethod
from app.schemas.common import TimestampedRead

ExpenseCategory = Literal[
    "fuel", "maintenance", "salary", "rent", "insurance", "utilities", "marketing", "rto", "other"
]


class ExpenseCreate(BaseModel):
    category: ExpenseCategory = "other"
    description: str = Field(min_length=2, max_length=300)
    amount: Decimal = Field(gt=Decimal("0"))
    payment_method: PaymentMethod = PaymentMethod.UPI
    expense_date: date
    reference_number: str | None = Field(default=None, max_length=120)
    receipt_path: str | None = Field(default=None, max_length=500)
    notes: str | None = None


class ExpenseUpdate(BaseModel):
    category: ExpenseCategory | None = None
    description: str | None = Field(default=None, min_length=2, max_length=300)
    amount: Decimal | None = Field(default=None, gt=Decimal("0"))
    payment_method: PaymentMethod | None = None
    expense_date: date | None = None
    reference_number: str | None = Field(default=None, max_length=120)
    receipt_path: str | None = Field(default=None, max_length=500)
    notes: str | None = None
    is_archived: bool | None = None


class ExpenseRead(TimestampedRead):
    school_id: UUID
    category: ExpenseCategory
    description: str
    amount: Decimal
    payment_method: PaymentMethod
    expense_date: date
    reference_number: str | None = None
    receipt_path: str | None = None
    notes: str | None = None
    created_by_id: UUID | None = None
    is_archived: bool


class MonthlyExpensePoint(BaseModel):
    period: str
    amount: Decimal
    count: int


class ExpenseSummaryResponse(BaseModel):
    start_date: date | None = None
    end_date: date | None = None
    total_expenses: Decimal
    verified_revenue: Decimal
    net_operating_balance: Decimal
    by_category: dict[str, Decimal]
    by_month: list[MonthlyExpensePoint]

