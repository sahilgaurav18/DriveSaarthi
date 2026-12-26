"""Learner Licence (LL) and Driving Licence (DL) tracking endpoints."""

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
    get_current_student_record,
    get_pagination,
    require_school_staff,
)
from app.core.database import get_db
from app.models.base import LicenceStatus, LicenceType, UserRole
from app.models.licence import LicenceApplication
from app.models.student import Student
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.licence import (
    LicenceApplicationCreate,
    LicenceApplicationRead,
    LicenceApplicationUpdate,
)

router = APIRouter(prefix="/licences", tags=["Licences"])


@router.get(
    "",
    response_model=PaginatedResponse[LicenceApplicationRead],
    summary="List learner & driving licence applications",
)
def list_licences(
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
    pagination: Annotated[PaginationParams, Depends(get_pagination)],
    student_id: uuid.UUID | None = Query(default=None),
    licence_type: LicenceType | None = Query(default=None),
    app_status: LicenceStatus | None = Query(default=None, alias="status"),
) -> dict:
    filters = [LicenceApplication.school_id == ctx.school_id]
    if ctx.role == UserRole.STUDENT:
        student = get_current_student_record(ctx, db)
        if student is None:
            return build_paginated([], 0, pagination)
        filters.append(LicenceApplication.student_id == student.id)
    elif student_id is not None:
        filters.append(LicenceApplication.student_id == student_id)

    if licence_type is not None:
        filters.append(LicenceApplication.licence_type == licence_type.value)
    if app_status is not None:
        filters.append(LicenceApplication.status == app_status.value)

    total = db.execute(select(func.count(LicenceApplication.id)).where(*filters)).scalar_one()
    rows = db.execute(
        select(LicenceApplication)
        .where(*filters)
        .order_by(LicenceApplication.created_at.desc())
        .offset(pagination.offset)
        .limit(pagination.page_size)
    ).scalars().all()
    return build_paginated([LicenceApplicationRead.model_validate(r) for r in rows], total, pagination)


@router.post(
    "",
    response_model=LicenceApplicationRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new learner or driving licence application",
)
def create_licence(
    payload: LicenceApplicationCreate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> LicenceApplicationRead:
    if not db.execute(
        select(Student.id).where(Student.id == payload.student_id, Student.school_id == ctx.school_id)
    ).first():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")

    record = LicenceApplication(
        school_id=ctx.school_id,
        student_id=payload.student_id,
        licence_type=payload.licence_type.value,
        vehicle_class=payload.vehicle_class.upper(),
        application_number=payload.application_number,
        rto_office=payload.rto_office,
        application_date=payload.application_date,
        slot_date=payload.slot_date,
        test_date=payload.test_date,
        status=payload.status.value,
        document_paths=payload.document_paths,
        notes=payload.notes,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return LicenceApplicationRead.model_validate(record)


@router.get(
    "/{licence_id}",
    response_model=LicenceApplicationRead,
    summary="Get licence application details",
)
def get_licence(
    licence_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
) -> LicenceApplicationRead:
    record = db.execute(
        select(LicenceApplication).where(
            LicenceApplication.id == licence_id,
            LicenceApplication.school_id == ctx.school_id,
        )
    ).scalar_one_or_none()
    if record is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Licence application not found.")
    if ctx.role == UserRole.STUDENT:
        student = get_current_student_record(ctx, db)
        if student is None or record.student_id != student.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
    return LicenceApplicationRead.model_validate(record)


@router.patch(
    "/{licence_id}",
    response_model=LicenceApplicationRead,
    summary="Update licence application status, test result, or issued details",
)
def update_licence(
    licence_id: uuid.UUID,
    payload: LicenceApplicationUpdate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> LicenceApplicationRead:
    record = db.execute(
        select(LicenceApplication).where(
            LicenceApplication.id == licence_id,
            LicenceApplication.school_id == ctx.school_id,
        )
    ).scalar_one_or_none()
    if record is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Licence application not found.")

    updates = payload.model_dump(exclude_unset=True)
    if "vehicle_class" in updates and updates["vehicle_class"]:
        updates["vehicle_class"] = updates["vehicle_class"].upper()
    for field, value in updates.items():
        setattr(record, field, value.value if hasattr(value, "value") else value)
    db.commit()
    db.refresh(record)
    return LicenceApplicationRead.model_validate(record)


@router.delete(
    "/{licence_id}",
    response_model=MessageResponse,
    summary="Delete a licence application",
)
def delete_licence(
    licence_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> MessageResponse:
    record = db.execute(
        select(LicenceApplication).where(
            LicenceApplication.id == licence_id,
            LicenceApplication.school_id == ctx.school_id,
        )
    ).scalar_one_or_none()
    if record is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Licence application not found.")
    db.delete(record)
    db.commit()
    return MessageResponse(message="Licence application deleted.")
