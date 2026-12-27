"""Training vehicle model."""

from __future__ import annotations

import uuid
from datetime import date

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import (
    Base,
    TenantMixin,
    TimestampMixin,
    TransmissionType,
    UUIDPrimaryKeyMixin,
    VehicleCategory,
    VehicleStatus,
)


class Vehicle(Base, UUIDPrimaryKeyMixin, TenantMixin, TimestampMixin):
    """Training vehicle fleet record scoped to a driving school."""

    __tablename__ = "vehicles"
    __table_args__ = (
        UniqueConstraint("school_id", "registration_number", name="uq_vehicles_school_registration"),
        CheckConstraint(
            "vehicle_type IN ('two_wheeler', 'three_wheeler', 'four_wheeler', 'commercial', 'refresher', 'custom')",
            name="vehicle_type_valid",
        ),
        CheckConstraint(
            "transmission IN ('manual', 'automatic', 'electric')",
            name="transmission_valid",
        ),
        CheckConstraint(
            "status IN ('active', 'maintenance', 'inactive')",
            name="status_valid",
        ),
        CheckConstraint("odometer_km >= 0", name="odometer_non_negative"),
        Index("ix_vehicles_school_status", "school_id", "status"),
        Index(
            "uq_vehicles_school_instructor",
            "school_id",
            "assigned_instructor_id",
            unique=True,
            postgresql_where=text("assigned_instructor_id IS NOT NULL"),
            sqlite_where=text("assigned_instructor_id IS NOT NULL"),
        ),
    )

    registration_number: Mapped[str] = mapped_column(String(40), nullable=False)
    assigned_instructor_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("instructors.id", ondelete="SET NULL"),
        nullable=True,
    )
    make: Mapped[str] = mapped_column(String(80), nullable=False)
    model: Mapped[str] = mapped_column(String(80), nullable=False)
    year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    vehicle_type: Mapped[str] = mapped_column(
        String(40),
        default=VehicleCategory.FOUR_WHEELER.value,
        nullable=False,
    )
    transmission: Mapped[str] = mapped_column(
        String(30),
        default=TransmissionType.MANUAL.value,
        nullable=False,
    )
    fuel_type: Mapped[str | None] = mapped_column(String(40), nullable=True)
    dual_control: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    color: Mapped[str | None] = mapped_column(String(40), nullable=True)
    insurance_number: Mapped[str | None] = mapped_column(String(100), nullable=True)
    insurance_expiry: Mapped[date | None] = mapped_column(Date, nullable=True, index=True)
    puc_expiry: Mapped[date | None] = mapped_column(Date, nullable=True, index=True)
    fitness_expiry: Mapped[date | None] = mapped_column(Date, nullable=True, index=True)
    last_service_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    odometer_km: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    next_service_due_km: Mapped[int | None] = mapped_column(Integer, nullable=True)
    status: Mapped[str] = mapped_column(
        String(30),
        default=VehicleStatus.ACTIVE.value,
        nullable=False,
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    def __repr__(self) -> str:
        return f"<Vehicle id={self.id} reg={self.registration_number!r}>"
