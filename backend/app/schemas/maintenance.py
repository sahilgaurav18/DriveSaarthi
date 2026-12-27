"""Pydantic schemas for vehicle maintenance records and reminders."""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.common import TimestampedRead

MaintenanceCategory = Literal[
    "service", "repair", "tyre", "fuel", "insurance", "puc", "inspection", "other"
]
MaintenanceStatus = Literal["scheduled", "in_progress", "completed"]


class MaintenanceCreate(BaseModel):
    vehicle_id: UUID
    category: MaintenanceCategory = "service"
    description: str = Field(min_length=2, max_length=300)
    service_date: date
    next_service_date: date | None = None
    cost: Decimal = Field(default=Decimal("0.00"), ge=Decimal("0"))
    odometer_km: int | None = Field(default=None, ge=0)
    provider: str | None = Field(default=None, max_length=160)
    status: MaintenanceStatus = "completed"
    notes: str | None = None


class MaintenanceIssueReport(BaseModel):
    vehicle_id: UUID
    description: str = Field(min_length=2, max_length=300)


class MaintenanceUpdate(BaseModel):
    category: MaintenanceCategory | None = None
    description: str | None = Field(default=None, min_length=2, max_length=300)
    service_date: date | None = None
    next_service_date: date | None = None
    cost: Decimal | None = Field(default=None, ge=Decimal("0"))
    odometer_km: int | None = Field(default=None, ge=0)
    provider: str | None = Field(default=None, max_length=160)
    status: MaintenanceStatus | None = None
    notes: str | None = None
    is_archived: bool | None = None


class MaintenanceRead(TimestampedRead):
    school_id: UUID
    vehicle_id: UUID
    category: MaintenanceCategory
    description: str
    service_date: date
    next_service_date: date | None = None
    cost: Decimal
    odometer_km: int | None = None
    provider: str | None = None
    status: MaintenanceStatus
    notes: str | None = None
    created_by_id: UUID | None = None
    is_archived: bool


class MaintenanceSummaryResponse(BaseModel):
    total_records: int
    total_cost: Decimal
    by_category: dict[str, Decimal]
    upcoming_reminders: list[MaintenanceRead]

