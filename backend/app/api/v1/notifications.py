"""Notifications and reminders endpoints."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import (
    PaginationParams,
    SchoolContext,
    build_paginated,
    get_current_membership,
    get_pagination,
    require_school_staff,
)
from app.core.database import get_db
from app.models.base import NotificationCategory, NotificationStatus, UserRole, utcnow
from app.models.notification import Notification
from app.schemas.common import PaginatedResponse
from app.schemas.notification import NotificationCreate, NotificationRead
from app.services.notifications import create_notification

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get(
    "",
    response_model=PaginatedResponse[NotificationRead],
    summary="List notifications for the current user or driving school",
)
def list_notifications(
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
    pagination: Annotated[PaginationParams, Depends(get_pagination)],
    notif_status: NotificationStatus | None = Query(default=None, alias="status"),
    category: NotificationCategory | None = Query(default=None),
) -> dict:
    filters = [Notification.school_id == ctx.school_id]
    if ctx.role in (UserRole.STUDENT, UserRole.INSTRUCTOR):
        filters.append(Notification.recipient_user_id == ctx.user.id)
    if notif_status is not None:
        filters.append(Notification.status == notif_status.value)
    if category is not None:
        filters.append(Notification.category == category.value)

    total = db.execute(select(func.count(Notification.id)).where(*filters)).scalar_one()
    rows = db.execute(
        select(Notification)
        .where(*filters)
        .order_by(Notification.created_at.desc())
        .offset(pagination.offset)
        .limit(pagination.page_size)
    ).scalars().all()
    return build_paginated([NotificationRead.model_validate(n) for n in rows], total, pagination)


@router.post(
    "",
    response_model=NotificationRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create or schedule a notification/reminder",
)
def send_notification(
    payload: NotificationCreate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> NotificationRead:
    notification = create_notification(
        db,
        school_id=ctx.school_id,
        recipient_user_id=payload.recipient_user_id,
        student_id=payload.student_id,
        channel=payload.channel,
        category=payload.category,
        title=payload.title,
        message=payload.message,
        metadata_json=payload.metadata_json,
        scheduled_for=payload.scheduled_for,
    )
    db.commit()
    db.refresh(notification)
    return NotificationRead.model_validate(notification)


@router.patch(
    "/{notification_id}/read",
    response_model=NotificationRead,
    summary="Mark a notification as read",
)
def mark_notification_read(
    notification_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
) -> NotificationRead:
    notification = db.execute(
        select(Notification).where(
            Notification.id == notification_id,
            Notification.school_id == ctx.school_id,
        )
    ).scalar_one_or_none()
    if notification is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")
    if (
        ctx.role in (UserRole.STUDENT, UserRole.INSTRUCTOR)
        and notification.recipient_user_id != ctx.user.id
    ):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    notification.status = NotificationStatus.READ.value
    notification.read_at = utcnow()
    db.commit()
    db.refresh(notification)
    return NotificationRead.model_validate(notification)
