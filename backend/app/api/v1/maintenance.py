"""Persistent vehicle maintenance records, reminders, and analytics."""

from __future__ import annotations

import uuid
from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import (
    PaginationParams,
    SchoolContext,
    build_paginated,
    get_pagination,
    require_instructor,
    require_school_staff,
)
from app.core.database import get_db
from app.models.maintenance import MaintenanceRecord
from app.models.vehicle import Vehicle
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.maintenance import (
    MaintenanceCategory,
    MaintenanceCreate,
    MaintenanceRead,
    MaintenanceStatus,
    MaintenanceSummaryResponse,
    MaintenanceUpdate,
)

router = APIRouter(prefix="/maintenance", tags=["Vehicle Maintenance"])


@router.get(
    "/summary",
    response_model=MaintenanceSummaryResponse,
    summary="Vehicle maintenance cost analytics and upcoming reminders",
)
def get_maintenance_summary(
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
    within_days: int = Query(default=30, ge=1, le=365),
) -> MaintenanceSummaryResponse:
    rows = (
        db.execute(
            select(MaintenanceRecord).where(
                MaintenanceRecord.school_id == ctx.school_id,
                MaintenanceRecord.is_archived.is_(False),
            )
        )
        .scalars()
        .all()
    )
    total_cost = Decimal("0.00")
    by_category: dict[str, Decimal] = defaultdict(lambda: Decimal("0.00"))
    cutoff = date.today() + timedelta(days=within_days)
    reminders: list[MaintenanceRecord] = []

    for r in rows:
        amt = Decimal(str(r.cost)).quantize(Decimal("0.01"))
        total_cost += amt
        by_category[r.category] += amt
        if r.next_service_date is not None and r.next_service_date <= cutoff:
            reminders.append(r)

    reminders.sort(key=lambda x: x.next_service_date or date.max)
    return MaintenanceSummaryResponse(
        total_records=len(rows),
        total_cost=total_cost.quantize(Decimal("0.01")),
        by_category={k: v.quantize(Decimal("0.01")) for k, v in sorted(by_category.items())},
        upcoming_reminders=[MaintenanceRead.model_validate(r) for r in reminders],
    )


@router.get(
    "",
    response_model=PaginatedResponse[MaintenanceRead],
    summary="List vehicle maintenance records",
)
def list_maintenance(
    ctx: Annotated[SchoolContext, Depends(require_instructor)],
    db: Annotated[Session, Depends(get_db)],
    pagination: Annotated[PaginationParams, Depends(get_pagination)],
    vehicle_id: uuid.UUID | None = Query(default=None),
    category: MaintenanceCategory | None = Query(default=None),
    maint_status: MaintenanceStatus | None = Query(default=None, alias="status"),
    include_archived: bool = Query(default=False),
) -> dict:
    filters = [MaintenanceRecord.school_id == ctx.school_id]
    if not include_archived:
        filters.append(MaintenanceRecord.is_archived.is_(False))
    if vehicle_id is not None:
        filters.append(MaintenanceRecord.vehicle_id == vehicle_id)
    if category is not None:
        filters.append(MaintenanceRecord.category == category)
    if maint_status is not None:
        filters.append(MaintenanceRecord.status == maint_status)

    total = db.execute(select(func.count(MaintenanceRecord.id)).where(*filters)).scalar_one()
    rows = (
        db.execute(
            select(MaintenanceRecord)
            .where(*filters)
            .order_by(MaintenanceRecord.service_date.desc(), MaintenanceRecord.created_at.desc())
            .offset(pagination.offset)
            .limit(pagination.page_size)
        )
        .scalars()
        .all()
    )
    return build_paginated([MaintenanceRead.model_validate(r) for r in rows], total, pagination)


@router.post(
    "",
    response_model=MaintenanceRead,
    status_code=status.HTTP_201_CREATED,
    summary="Log a vehicle maintenance / service record",
)
def create_maintenance(
    payload: MaintenanceCreate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> MaintenanceRead:
    vehicle = db.execute(
        select(Vehicle).where(Vehicle.id == payload.vehicle_id, Vehicle.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if vehicle is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vehicle not found.")

    rec = MaintenanceRecord(
        school_id=ctx.school_id,
        vehicle_id=vehicle.id,
        category=payload.category,
        description=payload.description.strip(),
        service_date=payload.service_date,
        next_service_date=payload.next_service_date,
        cost=payload.cost.quantize(Decimal("0.01")),
        odometer_km=payload.odometer_km,
        provider=payload.provider,
        status=payload.status,
        notes=payload.notes,
        created_by_id=ctx.user.id,
        is_archived=False,
    )
    db.add(rec)

    if payload.status == "completed":
        if vehicle.last_service_date is None or payload.service_date >= vehicle.last_service_date:
            vehicle.last_service_date = payload.service_date
        if payload.odometer_km is not None and payload.odometer_km > vehicle.odometer_km:
            vehicle.odometer_km = payload.odometer_km

    db.commit()
    db.refresh(rec)
    return MaintenanceRead.model_validate(rec)


@router.patch(
    "/{record_id}",
    response_model=MaintenanceRead,
    summary="Update a maintenance record",
)
def update_maintenance(
    record_id: uuid.UUID,
    payload: MaintenanceUpdate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> MaintenanceRead:
    rec = db.execute(
        select(MaintenanceRecord).where(
            MaintenanceRecord.id == record_id,
            MaintenanceRecord.school_id == ctx.school_id,
        )
    ).scalar_one_or_none()
    if rec is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Maintenance record not found."
        )

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if field == "cost" and value is not None:
            setattr(rec, field, value.quantize(Decimal("0.01")))
        else:
            setattr(rec, field, value)

    db.commit()
    db.refresh(rec)
    return MaintenanceRead.model_validate(rec)


@router.delete(
    "/{record_id}",
    response_model=MessageResponse,
    summary="Archive a maintenance record",
)
def archive_maintenance(
    record_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> MessageResponse:
    rec = db.execute(
        select(MaintenanceRecord).where(
            MaintenanceRecord.id == record_id,
            MaintenanceRecord.school_id == ctx.school_id,
        )
    ).scalar_one_or_none()
    if rec is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Maintenance record not found."
        )
    rec.is_archived = True
    db.commit()
    return MessageResponse(message="Maintenance record archived.")

