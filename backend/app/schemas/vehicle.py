"""Vehicle fleet schemas."""

from __future__ import annotations

from datetime import date
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.base import TransmissionType, VehicleCategory, VehicleStatus
from app.schemas.common import TimestampedRead


class VehicleCreate(BaseModel):
    registration_number: str = Field(min_length=3, max_length=40)
    assigned_instructor_id: UUID | None = None
    make: str = Field(min_length=1, max_length=80)
    model: str = Field(min_length=1, max_length=80)
    year: int | None = Field(default=None, ge=1980, le=2100)
    vehicle_type: VehicleCategory = VehicleCategory.FOUR_WHEELER
    transmission: TransmissionType = TransmissionType.MANUAL
    fuel_type: str | None = Field(default=None, max_length=40)
    dual_control: bool = True
    color: str | None = Field(default=None, max_length=40)
    insurance_number: str | None = Field(default=None, max_length=100)
    insurance_expiry: date | None = None
    puc_expiry: date | None = None
    fitness_expiry: date | None = None
    last_service_date: date | None = None
    odometer_km: int = Field(default=0, ge=0)
    next_service_due_km: int | None = Field(default=None, ge=0)
    status: VehicleStatus = VehicleStatus.ACTIVE
    notes: str | None = None


class VehicleUpdate(BaseModel):
    registration_number: str | None = Field(default=None, min_length=3, max_length=40)
    assigned_instructor_id: UUID | None = None
    make: str | None = Field(default=None, min_length=1, max_length=80)
    model: str | None = Field(default=None, min_length=1, max_length=80)
    year: int | None = Field(default=None, ge=1980, le=2100)
    vehicle_type: VehicleCategory | None = None
    transmission: TransmissionType | None = None
    fuel_type: str | None = Field(default=None, max_length=40)
    dual_control: bool | None = None
    color: str | None = Field(default=None, max_length=40)
    insurance_number: str | None = Field(default=None, max_length=100)
    insurance_expiry: date | None = None
    puc_expiry: date | None = None
    fitness_expiry: date | None = None
    last_service_date: date | None = None
    odometer_km: int | None = Field(default=None, ge=0)
    next_service_due_km: int | None = Field(default=None, ge=0)
    status: VehicleStatus | None = None
    notes: str | None = None


class VehicleRead(TimestampedRead):
    school_id: UUID
    registration_number: str
    assigned_instructor_id: UUID | None = None
    make: str
    model: str
    year: int | None = None
    vehicle_type: VehicleCategory
    transmission: TransmissionType
    fuel_type: str | None = None
    dual_control: bool
    color: str | None = None
    insurance_number: str | None = None
    insurance_expiry: date | None = None
    puc_expiry: date | None = None
    fitness_expiry: date | None = None
    last_service_date: date | None = None
    odometer_km: int
    next_service_due_km: int | None = None
    status: VehicleStatus
    notes: str | None = None
