"""Learner Licence and Driving Licence schemas."""

from __future__ import annotations

from datetime import date
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.base import LicenceStatus, LicenceTestResult, LicenceType
from app.schemas.common import TimestampedRead


class LicenceApplicationCreate(BaseModel):
    student_id: UUID
    licence_type: LicenceType = LicenceType.LEARNER
    vehicle_class: str = Field(min_length=1, max_length=40)
    application_number: str | None = Field(default=None, max_length=100)
    rto_office: str | None = Field(default=None, max_length=150)
    application_date: date | None = None
    slot_date: date | None = None
    test_date: date | None = None
    status: LicenceStatus = LicenceStatus.DRAFT
    document_paths: list[str] | None = None
    notes: str | None = None


class LicenceApplicationUpdate(BaseModel):
    vehicle_class: str | None = Field(default=None, min_length=1, max_length=40)
    application_number: str | None = Field(default=None, max_length=100)
    rto_office: str | None = Field(default=None, max_length=150)
    application_date: date | None = None
    slot_date: date | None = None
    test_date: date | None = None
    test_result: LicenceTestResult | None = None
    licence_number: str | None = Field(default=None, max_length=100)
    issue_date: date | None = None
    expiry_date: date | None = None
    status: LicenceStatus | None = None
    document_paths: list[str] | None = None
    notes: str | None = None


class LicenceApplicationRead(TimestampedRead):
    school_id: UUID
    student_id: UUID
    licence_type: LicenceType
    vehicle_class: str
    application_number: str | None = None
    rto_office: str | None = None
    application_date: date | None = None
    slot_date: date | None = None
    test_date: date | None = None
    test_result: LicenceTestResult
    licence_number: str | None = None
    issue_date: date | None = None
    expiry_date: date | None = None
    status: LicenceStatus
    document_paths: list[str] | None = None
    notes: str | None = None
