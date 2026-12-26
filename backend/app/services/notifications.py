"""Notification creation and reminder scheduling helpers."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy.orm import Session

from app.models.base import (
    NotificationCategory,
    NotificationChannel,
    NotificationStatus,
    utcnow,
)
from app.models.notification import Notification


def create_notification(
    db: Session,
    *,
    school_id: uuid.UUID,
    title: str,
    message: str,
    recipient_user_id: uuid.UUID | None = None,
    student_id: uuid.UUID | None = None,
    channel: NotificationChannel = NotificationChannel.IN_APP,
    category: NotificationCategory = NotificationCategory.GENERAL,
    metadata_json: dict[str, Any] | None = None,
    scheduled_for: datetime | None = None,
) -> Notification:
    """Create a pending/scheduled/sent notification record ready for dispatch."""
    is_future = scheduled_for is not None and scheduled_for > utcnow()
    status = NotificationStatus.SCHEDULED.value if is_future else NotificationStatus.PENDING.value
    sent_at = None
    if channel == NotificationChannel.IN_APP and not is_future:
        status = NotificationStatus.SENT.value
        sent_at = utcnow()

    notification = Notification(
        school_id=school_id,
        recipient_user_id=recipient_user_id,
        student_id=student_id,
        channel=channel.value,
        category=category.value,
        title=title,
        message=message,
        metadata_json=metadata_json,
        status=status,
        scheduled_for=scheduled_for,
        sent_at=sent_at,
    )
    db.add(notification)
    return notification
