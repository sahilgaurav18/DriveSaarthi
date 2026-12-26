"""Learner Licence and Driving Licence application tracking model."""

from __future__ import annotations

import uuid
from datetime import date
from typing import Any

from sqlalchemy import (
    JSON,
    CheckConstraint,
    Date,
    ForeignKey,
    Index,
    String,
    Text,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import (
    Base,
    LicenceStatus,
    LicenceTestResult,
    LicenceType,
    TenantMixin,
    TimestampMixin,
    UUIDPrimaryKeyMixin,
)


class LicenceApplication(Base, UUIDPrimaryKeyMixin, TenantMixin, TimestampMixin):
    """Tracks learner licence (LL) and permanent driving licence (DL) lifecycle."""

    __tablename__ = "licence_applications"
    __table_args__ = (
        CheckConstraint(
            "licence_type IN ('learner', 'permanent', 'renewal', 'duplicate', 'endorsement')",
            name="licence_type_valid",
        ),
        CheckConstraint(
            "status IN ('draft', 'submitted', 'under_review', 'slot_booked', 'test_scheduled', 'passed', 'failed', 'issued', 'rejected', 'expired')",
            name="status_valid",
        ),
        CheckConstraint(
            "test_result IN ('pending', 'passed', 'failed', 'absent')",
            name="test_result_valid",
        ),
        Index("ix_licence_apps_school_status", "school_id", "status"),
        Index("ix_licence_apps_school_student", "school_id", "student_id"),
        Index("ix_licence_apps_expiry", "expiry_date"),
    )

    student_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("students.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    licence_type: Mapped[str] = mapped_column(
        String(30),
        default=LicenceType.LEARNER.value,
        nullable=False,
    )
    vehicle_class: Mapped[str] = mapped_column(String(40), nullable=False)
    application_number: Mapped[str | None] = mapped_column(String(100), nullable=True, index=True)
    rto_office: Mapped[str | None] = mapped_column(String(150), nullable=True)
    application_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    slot_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    test_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    test_result: Mapped[str] = mapped_column(
        String(30),
        default=LicenceTestResult.PENDING.value,
        nullable=False,
    )
    licence_number: Mapped[str | None] = mapped_column(String(100), nullable=True, index=True)
    issue_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    expiry_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(
        String(30),
        default=LicenceStatus.DRAFT.value,
        nullable=False,
    )
    document_paths: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    def __repr__(self) -> str:
        return f"<LicenceApplication id={self.id} type={self.licence_type!r} status={self.status!r}>"
