"""Notification and reminder model."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    JSON,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import (
    Base,
    NotificationCategory,
    NotificationChannel,
    NotificationStatus,
    TenantMixin,
    TimestampMixin,
    UUIDPrimaryKeyMixin,
)


class Notification(Base, UUIDPrimaryKeyMixin, TenantMixin, TimestampMixin):
    """Notification or scheduled reminder for bookings, fees, licences, and expiries."""

    __tablename__ = "notifications"
    __table_args__ = (
        CheckConstraint(
            "channel IN ('in_app', 'email', 'sms', 'whatsapp')",
            name="channel_valid",
        ),
        CheckConstraint(
            "category IN ('booking_reminder', 'payment_due', 'licence_update', 'document_expiry', 'progress_update', 'general')",
            name="category_valid",
        ),
        CheckConstraint(
            "status IN ('pending', 'scheduled', 'sent', 'failed', 'read')",
            name="status_valid",
        ),
        Index("ix_notifications_school_status", "school_id", "status"),
        Index("ix_notifications_recipient_status", "recipient_user_id", "status"),
    )

    recipient_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    student_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("students.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    channel: Mapped[str] = mapped_column(
        String(30),
        default=NotificationChannel.IN_APP.value,
        nullable=False,
    )
    category: Mapped[str] = mapped_column(
        String(40),
        default=NotificationCategory.GENERAL.value,
        nullable=False,
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    metadata_json: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    status: Mapped[str] = mapped_column(
        String(30),
        default=NotificationStatus.PENDING.value,
        nullable=False,
    )
    scheduled_for: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    def __repr__(self) -> str:
        return f"<Notification id={self.id} category={self.category!r} status={self.status!r}>"
