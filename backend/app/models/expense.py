"""School operating expense model."""

from __future__ import annotations

import uuid
from datetime import date
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    ForeignKey,
    Index,
    Numeric,
    String,
    Text,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import (
    Base,
    TenantMixin,
    TimestampMixin,
    UUIDPrimaryKeyMixin,
)


class Expense(Base, UUIDPrimaryKeyMixin, TenantMixin, TimestampMixin):
    """Recorded operating expense scoped to a driving school."""

    __tablename__ = "expenses"
    __table_args__ = (
        CheckConstraint(
            "category IN ('fuel', 'maintenance', 'salary', 'rent', 'insurance', 'utilities', 'marketing', 'rto', 'other')",
            name="category_valid",
        ),
        CheckConstraint(
            "payment_method IN ('cash', 'upi', 'card', 'bank_transfer', 'cheque', 'online')",
            name="payment_method_valid",
        ),
        CheckConstraint("amount > 0", name="amount_positive"),
        Index("ix_expenses_school_date", "school_id", "expense_date"),
        Index("ix_expenses_school_category", "school_id", "category"),
        Index("ix_expenses_school_archived", "school_id", "is_archived"),
    )

    category: Mapped[str] = mapped_column(String(40), default="other", nullable=False)
    description: Mapped[str] = mapped_column(String(300), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    payment_method: Mapped[str] = mapped_column(String(30), default="upi", nullable=False)
    expense_date: Mapped[date] = mapped_column(Date, nullable=False)
    reference_number: Mapped[str | None] = mapped_column(String(120), nullable=True)
    receipt_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    is_archived: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

