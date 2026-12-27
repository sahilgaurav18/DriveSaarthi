"""Notifications and reminders endpoints."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import (
    PaginationParams,
    SchoolContext,
    build_paginated,
    get_current_user,
    get_current_membership,
    get_pagination,
    require_school_staff,
)
from app.core.database import get_db
from app.models.base import NotificationCategory, NotificationStatus, UserRole, utcnow
from app.models.notification import Notification
from app.models.student import Student
from app.models.user import User
from app.schemas.common import PaginatedResponse
from app.schemas.notification import NotificationCreate, NotificationRead
from app.services.notifications import create_notification

router = APIRouter(prefix="/notifications", tags=["Notifications"])


def _owned_notification_filter(current_user: User):
    owned_students = select(Student.id).where(Student.user_id == current_user.id)
    return or_(
        Notification.recipient_user_id == current_user.id,
        Notification.student_id.in_(owned_students),
    )


@router.get(
    "/mine",
    response_model=PaginatedResponse[NotificationRead],
    summary="List notifications addressed to the authenticated account",
)
def list_my_notifications(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    pagination: Annotated[PaginationParams, Depends(get_pagination)],
    notif_status: NotificationStatus | None = Query(default=None, alias="status"),
) -> dict:
    filters = [_owned_notification_filter(current_user)]
    if notif_status is not None:
        filters.append(Notification.status == notif_status.value)
    total = db.execute(select(func.count(Notification.id)).where(*filters)).scalar_one()
    rows = db.execute(
        select(Notification)
        .where(*filters)
        .order_by(Notification.created_at.desc())
        .offset(pagination.offset)
        .limit(pagination.page_size)
    ).scalars().all()
    return build_paginated(
        [NotificationRead.model_validate(item) for item in rows],
        total,
        pagination,
    )


@router.patch("/mine/read-all", response_model=dict)
def mark_my_notifications_read(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    rows = db.execute(
        select(Notification).where(
            _owned_notification_filter(current_user),
            Notification.status != NotificationStatus.READ.value,
        )
    ).scalars().all()
    now = utcnow()
    for notification in rows:
        notification.status = NotificationStatus.READ.value
        notification.read_at = now
    db.commit()
    return {"updated": len(rows)}


@router.patch("/mine/{notification_id}/read", response_model=NotificationRead)
def mark_my_notification_read(
    notification_id: uuid.UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> NotificationRead:
    notification = db.execute(
        select(Notification).where(
            Notification.id == notification_id,
            _owned_notification_filter(current_user),
        )
    ).scalar_one_or_none()
    if notification is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")
    notification.status = NotificationStatus.READ.value
    notification.read_at = utcnow()
    db.commit()
    db.refresh(notification)
    return NotificationRead.model_validate(notification)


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
    if payload.student_id is not None:
        student_exists = db.execute(
            select(Student.id).where(
                Student.id == payload.student_id,
                Student.school_id == ctx.school_id,
            )
        ).first()
        if student_exists is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Student not found in this driving school.",
            )
    if payload.recipient_user_id is not None:
        from app.models.school import SchoolMember

        member_exists = db.execute(
            select(SchoolMember.id).where(
                SchoolMember.school_id == ctx.school_id,
                SchoolMember.user_id == payload.recipient_user_id,
            )
        ).first()
        student_user_exists = db.execute(
            select(Student.id).where(
                Student.school_id == ctx.school_id,
                Student.user_id == payload.recipient_user_id,
            )
        ).first()
        if member_exists is None and student_user_exists is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Recipient user does not belong to this driving school.",
            )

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
    "/read-all",
    response_model=dict,
    summary="Mark all notifications for the current user as read",
)
def mark_all_notifications_read(
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    filters = [
        Notification.school_id == ctx.school_id,
        Notification.status != NotificationStatus.READ.value,
    ]
    if ctx.role in (UserRole.STUDENT, UserRole.INSTRUCTOR):
        filters.append(Notification.recipient_user_id == ctx.user.id)
    rows = db.execute(select(Notification).where(*filters)).scalars().all()
    now = utcnow()
    for notification in rows:
        notification.status = NotificationStatus.READ.value
        notification.read_at = now
    db.commit()
    return {"updated": len(rows)}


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
