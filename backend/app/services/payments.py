"""Fee invoice calculation and payment reconciliation helpers."""

from __future__ import annotations

import hashlib
import json
import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.base import InvoiceStatus, PaymentStatus
from app.models.payment import Invoice, Payment
from app.models.payment_adjustment import PaymentAdjustment


def generate_doc_number(prefix: str) -> str:
    """Generate a collision-resistant human-readable number (e.g., INV-20261226-A1B2C3)."""
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d")
    suffix = uuid.uuid4().hex[:6].upper()
    return f"{prefix}-{stamp}-{suffix}"


def _norm_dec(val: Decimal | None) -> str | None:
    if val is None:
        return None
    return str(Decimal(str(val)).quantize(Decimal("0.01")))


def compute_payment_fingerprint(
    *,
    student_id: uuid.UUID,
    invoice_id: uuid.UUID | None,
    receipt_number: str | None,
    amount: Decimal | None,
    base_amount: Decimal | None,
    discount_amount: Decimal,
    effective_gst_rate: Decimal | None,
    govt_fee: Decimal,
    is_interstate: bool,
    currency: str,
    method: str,
    status: str,
    transaction_reference: str | None,
    paid_at: datetime | None,
    notes: str | None,
) -> str:
    """Compute a deterministic SHA-256 fingerprint for payment idempotency conflict detection."""
    paid_at_iso = None
    if paid_at is not None:
        dt = paid_at if paid_at.tzinfo is not None else paid_at.replace(tzinfo=timezone.utc)
        paid_at_iso = dt.astimezone(timezone.utc).isoformat()
    canonical = {
        "student_id": str(student_id),
        "invoice_id": str(invoice_id) if invoice_id is not None else None,
        "receipt_number": receipt_number.upper() if receipt_number else None,
        "amount": _norm_dec(amount),
        "base_amount": _norm_dec(base_amount),
        "discount_amount": _norm_dec(discount_amount),
        "gst_rate": _norm_dec(effective_gst_rate),
        "govt_fee": _norm_dec(govt_fee),
        "is_interstate": bool(is_interstate),
        "currency": currency.upper(),
        "method": method,
        "status": status,
        "transaction_reference": transaction_reference,
        "paid_at": paid_at_iso,
        "notes": notes,
    }
    encoded = json.dumps(canonical, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def compute_invoice_totals(
    subtotal: Decimal,
    discount_amount: Decimal,
    tax_amount: Decimal,
    govt_fee: Decimal = Decimal("0.00"),
) -> Decimal:
    """Compute non-negative invoice total using exact Decimal arithmetic."""
    total = (subtotal - discount_amount) + tax_amount + govt_fee
    return max(Decimal("0.00"), total.quantize(Decimal("0.01")))


def recalculate_invoice_balance(db: Session, invoice: Invoice) -> Invoice:
    """Recalculate amount_paid, balance_due, and status from completed payments minus refunds/reversals."""
    paid_sum = db.execute(
        select(func.coalesce(func.sum(Payment.amount), Decimal("0.00"))).where(
            Payment.invoice_id == invoice.id,
            Payment.school_id == invoice.school_id,
            Payment.status == PaymentStatus.COMPLETED.value,
        )
    ).scalar_one()

    adj_sum = db.execute(
        select(func.coalesce(func.sum(PaymentAdjustment.amount), Decimal("0.00")))
        .join(Payment, Payment.id == PaymentAdjustment.payment_id)
        .where(
            Payment.invoice_id == invoice.id,
            PaymentAdjustment.school_id == invoice.school_id,
            PaymentAdjustment.adjustment_type.in_(("refund", "reversal")),
        )
    ).scalar_one()

    paid = max(
        Decimal("0.00"),
        (Decimal(str(paid_sum)) - Decimal(str(adj_sum))).quantize(Decimal("0.01")),
    )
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
