"""Fee invoice calculation and payment reconciliation helpers."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.base import InvoiceStatus, PaymentStatus
from app.models.payment import Invoice, Payment


def generate_doc_number(prefix: str) -> str:
    """Generate a collision-resistant human-readable number (e.g., INV-20261226-A1B2C3)."""
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d")
    suffix = uuid.uuid4().hex[:6].upper()
    return f"{prefix}-{stamp}-{suffix}"


def compute_invoice_totals(
    subtotal: Decimal,
    discount_amount: Decimal,
    tax_amount: Decimal,
) -> Decimal:
    """Compute non-negative invoice total using exact Decimal arithmetic."""
    total = (subtotal - discount_amount) + tax_amount
    return max(Decimal("0.00"), total.quantize(Decimal("0.01")))


def recalculate_invoice_balance(db: Session, invoice: Invoice) -> Invoice:
    """Recalculate amount_paid, balance_due, and status from completed payments."""
    paid_sum = db.execute(
        select(func.coalesce(func.sum(Payment.amount), Decimal("0.00"))).where(
            Payment.invoice_id == invoice.id,
            Payment.school_id == invoice.school_id,
            Payment.status == PaymentStatus.COMPLETED.value,
        )
    ).scalar_one()

    paid = Decimal(str(paid_sum)).quantize(Decimal("0.01"))
    total = Decimal(str(invoice.total_amount)).quantize(Decimal("0.01"))
    balance = max(Decimal("0.00"), (total - paid).quantize(Decimal("0.01")))

    invoice.amount_paid = paid
    invoice.balance_due = balance

    if invoice.status != InvoiceStatus.CANCELLED.value:
        if balance <= Decimal("0.00") and total > Decimal("0.00"):
            invoice.status = InvoiceStatus.PAID.value
        elif paid > Decimal("0.00"):
            invoice.status = InvoiceStatus.PARTIALLY_PAID.value
        elif invoice.status == InvoiceStatus.PAID.value:
            invoice.status = InvoiceStatus.ISSUED.value

    return invoice
