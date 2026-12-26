"""Immutable payment adjustment (refund / reversal / correction) audit model."""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    CheckConstraint,
    DateTime,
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
    UUIDPrimaryKeyMixin,
    utcnow,
)


class PaymentAdjustment(Base, UUIDPrimaryKeyMixin, TenantMixin):
    """Append-only adjustment record tied to an existing Payment for audit integrity."""

    __tablename__ = "payment_adjustments"
    __table_args__ = (
        CheckConstraint(
            "adjustment_type IN ('refund', 'reversal', 'correction')",
            name="type_valid",
        ),
        CheckConstraint("amount > 0", name="amount_positive"),
        Index("ix_payment_adjustments_school_payment", "school_id", "payment_id"),
    )

    payment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("payments.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    adjustment_type: Mapped[str] = mapped_column(String(30), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    reference_number: Mapped[str | None] = mapped_column(String(120), nullable=True)
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        nullable=False,
    )

