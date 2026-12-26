"""Vehicle maintenance and service record model."""

from __future__ import annotations

import uuid
from datetime import date
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import (
    Base,
    TenantMixin,
    TimestampMixin,
    UUIDPrimaryKeyMixin,
)


class MaintenanceRecord(Base, UUIDPrimaryKeyMixin, TenantMixin, TimestampMixin):
    """Persistent service, repair, fuel, or inspection log for a vehicle."""

    __tablename__ = "maintenance_records"
    __table_args__ = (
        CheckConstraint(
            "category IN ('service', 'repair', 'tyre', 'fuel', 'insurance', 'puc', 'inspection', 'other')",
            name="category_valid",
        ),
        CheckConstraint(
            "status IN ('scheduled', 'in_progress', 'completed')",
            name="status_valid",
        ),
        CheckConstraint("cost >= 0", name="cost_non_negative"),
        Index("ix_maintenance_school_vehicle", "school_id", "vehicle_id"),
        Index("ix_maintenance_school_next_date", "school_id", "next_service_date"),
        Index("ix_maintenance_school_archived", "school_id", "is_archived"),
    )

    vehicle_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("vehicles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    category: Mapped[str] = mapped_column(String(40), default="service", nullable=False)
    description: Mapped[str] = mapped_column(String(300), nullable=False)
    service_date: Mapped[date] = mapped_column(Date, nullable=False)
    next_service_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    cost: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)
    odometer_km: Mapped[int | None] = mapped_column(Integer, nullable=True)
    provider: Mapped[str | None] = mapped_column(String(160), nullable=True)
    status: Mapped[str] = mapped_column(String(30), default="completed", nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    is_archived: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

