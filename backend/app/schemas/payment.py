"""Invoice, payment, authoritative fee calculation, and immutable adjustment schemas."""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.base import InvoiceStatus, PaymentMethod, PaymentStatus
from app.schemas.common import ORMModel, TimestampedRead

AdjustmentType = Literal["refund", "reversal", "correction"]


class FeeCalculateRequest(BaseModel):
    base_fee: Decimal = Field(ge=Decimal("0"))
    discount_amount: Decimal = Field(default=Decimal("0.00"), ge=Decimal("0"))
    gst_rate: Decimal = Field(default=Decimal("18.00"), ge=Decimal("0"), le=Decimal("100"))
    govt_fee: Decimal = Field(default=Decimal("0.00"), ge=Decimal("0"))
    is_interstate: bool = False
    paid_amount: Decimal = Field(default=Decimal("0.00"), ge=Decimal("0"))


class FeeBreakdownResponse(BaseModel):
    base_fee: Decimal
    discount_amount: Decimal
    taxable_amount: Decimal
    gst_rate: Decimal
    is_interstate: bool
    cgst_amount: Decimal
    sgst_amount: Decimal
    igst_amount: Decimal
    total_tax: Decimal
    govt_fee: Decimal
    total_payable: Decimal
    paid_amount: Decimal
    outstanding_amount: Decimal


class InvoiceCreate(BaseModel):
    student_id: UUID
    enrollment_id: UUID | None = None
    invoice_number: str | None = Field(default=None, max_length=60)
    subtotal: Decimal = Field(ge=Decimal("0"))
    discount_amount: Decimal = Field(default=Decimal("0.00"), ge=Decimal("0"))
    tax_amount: Decimal = Field(default=Decimal("0.00"), ge=Decimal("0"))
    gst_rate: Decimal | None = Field(default=None, ge=Decimal("0"), le=Decimal("100"))
    govt_fee: Decimal | None = Field(default=None, ge=Decimal("0"))
    is_interstate: bool = False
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
    gst_rate: Decimal | None = None
    cgst_amount: Decimal | None = None
    sgst_amount: Decimal | None = None
    igst_amount: Decimal | None = None
    govt_fee: Decimal | None = None
    is_interstate: bool | None = False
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
    idempotency_key: str | None = Field(default=None, min_length=1, max_length=128)
    amount: Decimal | None = Field(default=None, gt=Decimal("0"))
    base_amount: Decimal | None = Field(default=None, ge=Decimal("0"))
    discount_amount: Decimal = Field(default=Decimal("0.00"), ge=Decimal("0"))
    gst_rate: Decimal | None = Field(default=None, ge=Decimal("0"), le=Decimal("100"))
    govt_fee: Decimal = Field(default=Decimal("0.00"), ge=Decimal("0"))
    is_interstate: bool = False
    currency: str = Field(default="INR", max_length=10)
    method: PaymentMethod = PaymentMethod.UPI
    status: PaymentStatus = PaymentStatus.COMPLETED
    transaction_reference: str | None = Field(default=None, max_length=150)
    paid_at: datetime | None = None
    notes: str | None = None


class PaymentAdjustmentCreate(BaseModel):
    adjustment_type: AdjustmentType
    amount: Decimal = Field(gt=Decimal("0"))
    reason: str = Field(min_length=3, max_length=1000)
    reference_number: str | None = Field(default=None, max_length=120)


class PaymentAdjustmentRead(ORMModel):
    id: UUID
    school_id: UUID
    payment_id: UUID
    adjustment_type: AdjustmentType
    amount: Decimal
    reason: str
    reference_number: str | None = None
    created_by_id: UUID | None = None
    created_at: datetime


class PaymentRead(TimestampedRead):
    school_id: UUID
    student_id: UUID
    invoice_id: UUID | None = None
    receipt_number: str
    idempotency_key: str | None = None
    amount: Decimal
    base_amount: Decimal | None = None
    discount_amount: Decimal | None = None
    taxable_amount: Decimal | None = None
    gst_rate: Decimal | None = None
    cgst_amount: Decimal | None = None
    sgst_amount: Decimal | None = None
    igst_amount: Decimal | None = None
    govt_fee: Decimal | None = None
    is_interstate: bool | None = False
    verification_status: str = "verified"
    currency: str
    method: PaymentMethod
    status: PaymentStatus
    transaction_reference: str | None = None
    paid_at: datetime
    recorded_by_id: UUID | None = None
    notes: str | None = None
