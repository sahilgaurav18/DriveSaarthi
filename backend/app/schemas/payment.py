"""Invoice and payment schemas."""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.base import InvoiceStatus, PaymentMethod, PaymentStatus
from app.schemas.common import TimestampedRead


class InvoiceCreate(BaseModel):
    student_id: UUID
    enrollment_id: UUID | None = None
    invoice_number: str | None = Field(default=None, max_length=60)
    subtotal: Decimal = Field(ge=Decimal("0"))
    discount_amount: Decimal = Field(default=Decimal("0.00"), ge=Decimal("0"))
    tax_amount: Decimal = Field(default=Decimal("0.00"), ge=Decimal("0"))
    due_date: date | None = None
    notes: str | None = None


class InvoiceUpdate(BaseModel):
    discount_amount: Decimal | None = Field(default=None, ge=Decimal("0"))
    tax_amount: Decimal | None = Field(default=None, ge=Decimal("0"))
    due_date: date | None = None
    status: InvoiceStatus | None = None
    notes: str | None = None


class InvoiceRead(TimestampedRead):
    school_id: UUID
    student_id: UUID
    enrollment_id: UUID | None = None
    invoice_number: str
    subtotal: Decimal
    discount_amount: Decimal
    tax_amount: Decimal
    total_amount: Decimal
    amount_paid: Decimal
    balance_due: Decimal
    due_date: date | None = None
    status: InvoiceStatus
    notes: str | None = None


class PaymentCreate(BaseModel):
    student_id: UUID
    invoice_id: UUID | None = None
    receipt_number: str | None = Field(default=None, max_length=60)
    amount: Decimal = Field(gt=Decimal("0"))
    currency: str = Field(default="INR", max_length=10)
    method: PaymentMethod = PaymentMethod.UPI
    status: PaymentStatus = PaymentStatus.COMPLETED
    transaction_reference: str | None = Field(default=None, max_length=150)
    paid_at: datetime | None = None
    notes: str | None = None


class PaymentRead(TimestampedRead):
    school_id: UUID
    student_id: UUID
    invoice_id: UUID | None = None
    receipt_number: str
    amount: Decimal
    currency: str
    method: PaymentMethod
    status: PaymentStatus
    transaction_reference: str | None = None
    paid_at: datetime
    recorded_by_id: UUID | None = None
    notes: str | None = None
