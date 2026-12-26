"""Fee invoice and payment transaction models."""

from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import (
    Base,
    InvoiceStatus,
    PaymentMethod,
    PaymentStatus,
    TenantMixin,
    TimestampMixin,
    UUIDPrimaryKeyMixin,
    utcnow,
)


class Invoice(Base, UUIDPrimaryKeyMixin, TenantMixin, TimestampMixin):
    """Fee invoice billed to a student (optionally tied to a course enrollment)."""

    __tablename__ = "invoices"
    __table_args__ = (
        UniqueConstraint("school_id", "invoice_number", name="uq_invoices_school_invoice_number"),
        CheckConstraint(
            "status IN ('draft', 'issued', 'partially_paid', 'paid', 'overdue', 'cancelled')",
            name="status_valid",
        ),
        CheckConstraint("subtotal >= 0", name="subtotal_non_negative"),
        CheckConstraint("discount_amount >= 0", name="discount_non_negative"),
        CheckConstraint("tax_amount >= 0", name="tax_non_negative"),
        CheckConstraint("total_amount >= 0", name="total_non_negative"),
        CheckConstraint("amount_paid >= 0", name="amount_paid_non_negative"),
        CheckConstraint("balance_due >= 0", name="balance_due_non_negative"),
        Index("ix_invoices_school_status", "school_id", "status"),
        Index("ix_invoices_school_due_date", "school_id", "due_date"),
    )

    student_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("students.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    enrollment_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("enrollments.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    invoice_number: Mapped[str] = mapped_column(String(60), nullable=False)
    subtotal: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    discount_amount: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=Decimal("0.00"),
        nullable=False,
    )
    tax_amount: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=Decimal("0.00"),
        nullable=False,
    )
    total_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    amount_paid: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=Decimal("0.00"),
        nullable=False,
    )
    balance_due: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    due_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    gst_rate: Mapped[Decimal | None] = mapped_column(Numeric(5, 2), nullable=True)
    cgst_amount: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    sgst_amount: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    igst_amount: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    govt_fee: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    is_interstate: Mapped[bool | None] = mapped_column(Boolean, default=False, nullable=True)
    status: Mapped[str] = mapped_column(
        String(30),
        default=InvoiceStatus.ISSUED.value,
        nullable=False,
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    payments: Mapped[list[Payment]] = relationship(
        "Payment",
        back_populates="invoice",
    )

    def __repr__(self) -> str:
        return f"<Invoice id={self.id} number={self.invoice_number!r} status={self.status!r}>"


class Payment(Base, UUIDPrimaryKeyMixin, TenantMixin, TimestampMixin):
    """Payment transaction recorded against a student / invoice."""

    __tablename__ = "payments"
    __table_args__ = (
        UniqueConstraint("school_id", "receipt_number", name="uq_payments_school_receipt_number"),
        UniqueConstraint("school_id", "idempotency_key", name="uq_payments_school_idempotency_key"),
        CheckConstraint(
            "method IN ('cash', 'upi', 'card', 'bank_transfer', 'cheque', 'online')",
            name="method_valid",
        ),
        CheckConstraint(
            "status IN ('pending', 'completed', 'failed', 'refunded')",
            name="status_valid",
        ),
        CheckConstraint("amount > 0", name="amount_positive"),
        Index("ix_payments_school_paid_at", "school_id", "paid_at"),
        Index("ix_payments_school_status", "school_id", "status"),
    )

    student_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("students.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    invoice_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("invoices.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    receipt_number: Mapped[str] = mapped_column(String(60), nullable=False)
    idempotency_key: Mapped[str | None] = mapped_column(String(128), nullable=True)
    request_fingerprint: Mapped[str | None] = mapped_column(String(64), nullable=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    base_amount: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    discount_amount: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    taxable_amount: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    gst_rate: Mapped[Decimal | None] = mapped_column(Numeric(5, 2), nullable=True)
    cgst_amount: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    sgst_amount: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    igst_amount: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    govt_fee: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    is_interstate: Mapped[bool | None] = mapped_column(Boolean, default=False, nullable=True)
    verification_status: Mapped[str] = mapped_column(String(20), default="verified", nullable=False)
    currency: Mapped[str] = mapped_column(String(10), default="INR", nullable=False)
    method: Mapped[str] = mapped_column(
        String(30),
        default=PaymentMethod.UPI.value,
        nullable=False,
    )
    status: Mapped[str] = mapped_column(
        String(30),
        default=PaymentStatus.COMPLETED.value,
        nullable=False,
    )
    transaction_reference: Mapped[str | None] = mapped_column(String(150), nullable=True)
    paid_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        nullable=False,
    )
    recorded_by_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    invoice: Mapped[Invoice | None] = relationship("Invoice", back_populates="payments")

    def __repr__(self) -> str:
        return f"<Payment id={self.id} receipt={self.receipt_number!r} amount={self.amount}>"
