"""Vehicle fleet management endpoints."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import (
    PaginationParams,
    SchoolContext,
    build_paginated,
    get_pagination,
    require_instructor,
    require_school_staff,
)
from app.core.database import get_db, handle_integrity_error
from app.models.base import VehicleCategory, VehicleStatus
from app.models.vehicle import Vehicle
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.vehicle import VehicleCreate, VehicleRead, VehicleUpdate

router = APIRouter(prefix="/vehicles", tags=["Vehicles"])


@router.get(
    "",
    response_model=PaginatedResponse[VehicleRead],
    summary="List vehicles in the current driving school fleet",
)
def list_vehicles(
    ctx: Annotated[SchoolContext, Depends(require_instructor)],
    db: Annotated[Session, Depends(get_db)],
    pagination: Annotated[PaginationParams, Depends(get_pagination)],
    vehicle_status: VehicleStatus | None = Query(default=None, alias="status"),
    vehicle_type: VehicleCategory | None = Query(default=None),
) -> dict:
    filters = [Vehicle.school_id == ctx.school_id]
    if vehicle_status is not None:
        filters.append(Vehicle.status == vehicle_status.value)
    if vehicle_type is not None:
        filters.append(Vehicle.vehicle_type == vehicle_type.value)

    total = db.execute(select(func.count(Vehicle.id)).where(*filters)).scalar_one()
    rows = db.execute(
        select(Vehicle)
        .where(*filters)
        .order_by(Vehicle.created_at.desc())
        .offset(pagination.offset)
        .limit(pagination.page_size)
    ).scalars().all()
    return build_paginated([VehicleRead.model_validate(v) for v in rows], total, pagination)


@router.post(
    "",
    response_model=VehicleRead,
    status_code=status.HTTP_201_CREATED,
    summary="Add a training vehicle to the fleet",
)
def create_vehicle(
    payload: VehicleCreate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> VehicleRead:
    vehicle = Vehicle(
        school_id=ctx.school_id,
        registration_number=payload.registration_number.upper(),
        make=payload.make,
        model=payload.model,
        year=payload.year,
        vehicle_type=payload.vehicle_type.value,
        transmission=payload.transmission.value,
        fuel_type=payload.fuel_type,
        dual_control=payload.dual_control,
        color=payload.color,
        insurance_number=payload.insurance_number,
        insurance_expiry=payload.insurance_expiry,
        puc_expiry=payload.puc_expiry,
        fitness_expiry=payload.fitness_expiry,
        last_service_date=payload.last_service_date,
        odometer_km=payload.odometer_km,
        next_service_due_km=payload.next_service_due_km,
        status=payload.status.value,
        notes=payload.notes,
    )
    db.add(vehicle)
    try:
        db.commit()
        db.refresh(vehicle)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=handle_integrity_error(exc),
        ) from exc
    return VehicleRead.model_validate(vehicle)


@router.get(
    "/{vehicle_id}",
    response_model=VehicleRead,
    summary="Get vehicle details",
)
def get_vehicle(
    vehicle_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(require_instructor)],
    db: Annotated[Session, Depends(get_db)],
) -> VehicleRead:
    vehicle = db.execute(
        select(Vehicle).where(Vehicle.id == vehicle_id, Vehicle.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if vehicle is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vehicle not found.")
    return VehicleRead.model_validate(vehicle)


@router.patch(
    "/{vehicle_id}",
    response_model=VehicleRead,
    summary="Update vehicle details or compliance dates",
)
def update_vehicle(
    vehicle_id: uuid.UUID,
    payload: VehicleUpdate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> VehicleRead:
    vehicle = db.execute(
        select(Vehicle).where(Vehicle.id == vehicle_id, Vehicle.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if vehicle is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vehicle not found.")

    updates = payload.model_dump(exclude_unset=True)
    if "registration_number" in updates and updates["registration_number"]:
        updates["registration_number"] = updates["registration_number"].upper()
    for field, value in updates.items():
        setattr(vehicle, field, value.value if hasattr(value, "value") else value)
    try:
        db.commit()
        db.refresh(vehicle)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=handle_integrity_error(exc),
        ) from exc
    return VehicleRead.model_validate(vehicle)


@router.delete(
    "/{vehicle_id}",
    response_model=MessageResponse,
    summary="Remove a vehicle from the fleet",
)
def delete_vehicle(
    vehicle_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> MessageResponse:
    vehicle = db.execute(
        select(Vehicle).where(Vehicle.id == vehicle_id, Vehicle.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if vehicle is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vehicle not found.")
    db.delete(vehicle)
    db.commit()
    return MessageResponse(message="Vehicle deleted.")
