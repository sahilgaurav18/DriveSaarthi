"""Notification and reminder schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.base import NotificationCategory, NotificationChannel, NotificationStatus
from app.schemas.common import TimestampedRead


class NotificationCreate(BaseModel):
    recipient_user_id: UUID | None = None
    student_id: UUID | None = None
    channel: NotificationChannel = NotificationChannel.IN_APP
    category: NotificationCategory = NotificationCategory.GENERAL
    title: str = Field(min_length=2, max_length=200)
    message: str = Field(min_length=2, max_length=4000)
    metadata_json: dict[str, Any] | None = None
    scheduled_for: datetime | None = None


class NotificationRead(TimestampedRead):
    school_id: UUID
    recipient_user_id: UUID | None = None
    student_id: UUID | None = None
    channel: NotificationChannel
    category: NotificationCategory
    title: str
    message: str
    metadata_json: dict[str, Any] | None = None
    status: NotificationStatus
    scheduled_for: datetime | None = None
    sent_at: datetime | None = None
    read_at: datetime | None = None
