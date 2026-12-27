"""Instructor management and login-account provisioning endpoints."""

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
    get_current_instructor_record,
    get_current_membership,
    get_current_student_record,
    get_pagination,
    require_school_owner,
    require_school_staff,
)
from app.core.database import get_db, handle_integrity_error
from app.models.base import UserRole
from app.models.booking import Booking
from app.models.instructor import Instructor
from app.models.school import SchoolMember
from app.models.student import Enrollment
from app.models.user import User
from app.models.vehicle import Vehicle
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.instructor import (
    InstructorAccountUpdateRequest,
    InstructorCreate,
    InstructorRead,
    InstructorUpdate,
)
from app.services.supabase_auth import (
    SupabaseAuthError,
    SupabaseAuthService,
    get_supabase_auth_service,
)

router = APIRouter(prefix="/instructors", tags=["Instructors"])


def _student_assigned_instructor_ids(
    db: Session,
    school_id: uuid.UUID,
    student_id: uuid.UUID,
) -> set[uuid.UUID]:
    enrolled = db.execute(
        select(Enrollment.assigned_instructor_id).where(
            Enrollment.school_id == school_id,
            Enrollment.student_id == student_id,
            Enrollment.assigned_instructor_id.is_not(None),
        )
    ).scalars().all()
    booked = db.execute(
        select(Booking.instructor_id).where(
            Booking.school_id == school_id,
            Booking.student_id == student_id,
        )
    ).scalars().all()
    return {iid for iid in enrolled if iid is not None} | set(booked)


def _to_student_safe_instructor_read(db: Session, instructor: Instructor) -> InstructorRead:
    base = _to_instructor_read(db, instructor)
    return base.model_copy(
        update={
            "employee_code": "ASSIGNED",
            "licence_number": "VERIFIED",
            "licence_expiry": None,
            "hourly_rate": base.hourly_rate.__class__("0.00"),
        }
    )


def _batch_to_instructor_reads(db: Session, instructors: list[Instructor]) -> list[InstructorRead]:
    """Batch-load login-account status for many instructors in 1 query (no N+1)."""
    if not instructors:
        return []
    user_ids = [i.user_id for i in instructors if i.user_id is not None]
    school_ids = {i.school_id for i in instructors}
    active_by_key: dict[tuple[uuid.UUID, uuid.UUID], bool] = {}
    if user_ids:
        members = db.execute(
            select(SchoolMember.school_id, SchoolMember.user_id, SchoolMember.is_active).where(
                SchoolMember.school_id.in_(school_ids),
                SchoolMember.user_id.in_(user_ids),
            )
        ).all()
        active_by_key = {(m.school_id, m.user_id): bool(m.is_active) for m in members}

    results: list[InstructorRead] = []
    for inst in instructors:
        has_login = inst.user_id is not None
        login_active = bool(active_by_key.get((inst.school_id, inst.user_id), False)) if has_login else False
        results.append(
            InstructorRead.model_validate(inst).model_copy(
                update={"has_login_account": has_login, "login_active": login_active}
            )
        )
    return results


def _to_instructor_read(db: Session, instructor: Instructor) -> InstructorRead:
    return _batch_to_instructor_reads(db, [instructor])[0]


def _auto_code(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:6].upper()}"


async def _provision_instructor_login(
    *,
    db: Session,
    auth_service: SupabaseAuthService,
    ctx: SchoolContext,
    instructor: Instructor,
    login_email: str,
    temp_password: str,
) -> uuid.UUID | None:
    """Create or link a Supabase Auth user + `SchoolMember(role='instructor')`.

    Returns newly created Supabase Auth UID (so caller can roll back if DB fails).
    """
    norm_email = login_email.strip().lower()
    created_auth_uid: uuid.UUID | None = None

    user = db.execute(select(User).where(User.email == norm_email)).scalar_one_or_none()
    if user is None:
        auth_resp = await auth_service.admin_create_user(
            email=norm_email,
            password=temp_password,
            full_name=instructor.full_name,
            phone=instructor.phone,
        )
        raw_id = auth_resp.get("id") or (auth_resp.get("user") or {}).get("id")
        if not raw_id:
            raise SupabaseAuthError("Supabase Auth did not return a user ID.", 502)
        created_auth_uid = uuid.UUID(str(raw_id))
        user = User(
            auth_user_id=created_auth_uid,
            email=norm_email,
            full_name=instructor.full_name,
            phone=instructor.phone,
            is_active=True,
            is_super_admin=False,
        )
        db.add(user)
        db.flush()
    else:
        await auth_service.admin_update_user_password(
            auth_user_id=str(user.auth_user_id),
            password=temp_password,
        )

    member = db.execute(
        select(SchoolMember).where(
            SchoolMember.school_id == ctx.school_id,
            SchoolMember.user_id == user.id,
        )
    ).scalar_one_or_none()
    if member is None:
        member = SchoolMember(
            school_id=ctx.school_id,
            user_id=user.id,
            role=UserRole.INSTRUCTOR.value,
            is_active=instructor.is_active,
            invited_by_id=ctx.user.id,
        )
        db.add(member)
    else:
        member.role = UserRole.INSTRUCTOR.value
        member.is_active = instructor.is_active

    instructor.user_id = user.id
    if not instructor.email:
        instructor.email = norm_email
    return created_auth_uid


@router.get(
    "",
    response_model=PaginatedResponse[InstructorRead],
    summary="List instructors in the current driving school",
)
def list_instructors(
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
    pagination: Annotated[PaginationParams, Depends(get_pagination)],
    is_active: bool | None = Query(default=None),
    gender: str | None = Query(default=None, pattern=r"^(female|male|non_binary|unspecified)$"),
    search: str | None = Query(default=None, max_length=100),
) -> dict:
    filters = [Instructor.school_id == ctx.school_id]
    if ctx.role == UserRole.INSTRUCTOR:
        current = get_current_instructor_record(ctx, db)
        if current is None:
            return build_paginated([], 0, pagination)
        filters.append(Instructor.id == current.id)
    elif ctx.role == UserRole.STUDENT:
        student = get_current_student_record(ctx, db)
        if student is None:
            return build_paginated([], 0, pagination)
        allowed_ids = _student_assigned_instructor_ids(db, ctx.school_id, student.id)
        if not allowed_ids:
            return build_paginated([], 0, pagination)
        filters.append(Instructor.id.in_(allowed_ids))
    if is_active is not None:
        filters.append(Instructor.is_active.is_(is_active))
    if gender is not None:
        filters.append(Instructor.gender == gender)
    if search:
        pattern = f"%{search.strip()}%"
        filters.append(Instructor.full_name.ilike(pattern))

    total = db.execute(select(func.count(Instructor.id)).where(*filters)).scalar_one()
    rows = db.execute(
        select(Instructor)
        .where(*filters)
        .order_by(Instructor.full_name.asc())
        .offset(pagination.offset)
        .limit(pagination.page_size)
    ).scalars().all()
    mapped = _batch_to_instructor_reads(db, list(rows))
    if ctx.role == UserRole.STUDENT:
        mapped = [
            item.model_copy(
                update={
                    "employee_code": "ASSIGNED",
                    "licence_number": "VERIFIED",
                    "licence_expiry": None,
                    "hourly_rate": item.hourly_rate.__class__("0.00"),
                }
            )
            for item in mapped
        ]
    return build_paginated(mapped, total, pagination)


@router.post(
    "",
    response_model=InstructorRead,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new driving instructor (with optional login account provisioning)",
)
async def create_instructor(
    payload: InstructorCreate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
    auth_service: Annotated[SupabaseAuthService, Depends(get_supabase_auth_service)],
) -> InstructorRead:
    if payload.create_login and not ctx.is_owner_or_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the School Owner can create instructor login credentials.",
        )

    login_email = str(payload.login_email or payload.email or "").strip().lower()
    if payload.create_login:
        if not login_email:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="A login email is required when creating login access.",
            )
        if not payload.temp_password or len(payload.temp_password) < 8:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Temporary password must be at least 8 characters.",
            )

    emp_code = (payload.employee_code or _auto_code("INST")).upper()
    lic_no = (payload.licence_number or _auto_code("DL")).upper()

    assigned_vehicle = None
    if payload.assigned_vehicle_id is not None:
        assigned_vehicle = db.execute(
            select(Vehicle).where(
                Vehicle.id == payload.assigned_vehicle_id,
                Vehicle.school_id == ctx.school_id,
            )
        ).scalar_one_or_none()
        if assigned_vehicle is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vehicle not found.")

    instructor = Instructor(
        school_id=ctx.school_id,
        user_id=payload.user_id,
        employee_code=emp_code,
        full_name=payload.full_name.strip(),
        email=str(payload.email).lower() if payload.email else (login_email or None),
        phone=payload.phone.strip(),
        gender=payload.gender,
        licence_number=lic_no,
        licence_expiry=payload.licence_expiry,
        specializations=payload.specializations,
        hourly_rate=payload.hourly_rate,
        max_daily_lessons=payload.max_daily_lessons,
        working_hours=payload.working_hours,
        is_active=payload.is_active,
    )
    db.add(instructor)

    created_auth_uid: uuid.UUID | None = None
    try:
        db.flush()
        if assigned_vehicle is not None:
            assigned_vehicle.assigned_instructor_id = instructor.id
        if payload.create_login:
            created_auth_uid = await _provision_instructor_login(
                db=db,
                auth_service=auth_service,
                ctx=ctx,
                instructor=instructor,
                login_email=login_email,
                temp_password=payload.temp_password or "",
            )
        db.commit()
        db.refresh(instructor)
    except SupabaseAuthError as exc:
        db.rollback()
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
    except IntegrityError as exc:
        db.rollback()
        if created_auth_uid is not None:
            await auth_service.admin_delete_user(auth_user_id=str(created_auth_uid))
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=handle_integrity_error(exc),
        ) from exc

    return _to_instructor_read(db, instructor)


@router.get(
    "/{instructor_id}",
    response_model=InstructorRead,
    summary="Get instructor details",
)
def get_instructor(
    instructor_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
) -> InstructorRead:
    instructor = db.execute(
        select(Instructor).where(
            Instructor.id == instructor_id,
            Instructor.school_id == ctx.school_id,
        )
    ).scalar_one_or_none()
    if instructor is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Instructor not found.")
    if ctx.role == UserRole.INSTRUCTOR:
        current = get_current_instructor_record(ctx, db)
        if current is None or instructor.id != current.id:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Instructor not found.")
    elif ctx.role == UserRole.STUDENT:
        student = get_current_student_record(ctx, db)
        if student is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Instructor not found.")
        allowed_ids = _student_assigned_instructor_ids(db, ctx.school_id, student.id)
        if instructor.id not in allowed_ids:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Instructor not found.")
        return _to_student_safe_instructor_read(db, instructor)
    return _to_instructor_read(db, instructor)


@router.patch(
    "/{instructor_id}",
    response_model=InstructorRead,
    summary="Update instructor details (syncs linked SchoolMember active status)",
)
def update_instructor(
    instructor_id: uuid.UUID,
    payload: InstructorUpdate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> InstructorRead:
    instructor = db.execute(
        select(Instructor).where(
            Instructor.id == instructor_id,
            Instructor.school_id == ctx.school_id,
        )
    ).scalar_one_or_none()
    if instructor is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Instructor not found.")

    updates = payload.model_dump(exclude_unset=True)
    has_vehicle_assignment = "assigned_vehicle_id" in updates
    assigned_vehicle_id = updates.pop("assigned_vehicle_id", None)
    assigned_vehicle = None
    if has_vehicle_assignment and assigned_vehicle_id is not None:
        assigned_vehicle = db.execute(
            select(Vehicle).where(
                Vehicle.id == assigned_vehicle_id,
                Vehicle.school_id == ctx.school_id,
            ).with_for_update()
        ).scalar_one_or_none()
        if assigned_vehicle is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vehicle not found.")
    if has_vehicle_assignment:
        existing_vehicle_assignments = db.execute(
            select(Vehicle).where(
                Vehicle.school_id == ctx.school_id,
                Vehicle.assigned_instructor_id == instructor.id,
            ).with_for_update()
        ).scalars().all()
        for vehicle in existing_vehicle_assignments:
            vehicle.assigned_instructor_id = None
        if assigned_vehicle is not None:
            assigned_vehicle.assigned_instructor_id = instructor.id
    if "employee_code" in updates and updates["employee_code"]:
        updates["employee_code"] = updates["employee_code"].upper()
    if "licence_number" in updates and updates["licence_number"]:
        updates["licence_number"] = updates["licence_number"].upper()
    if "email" in updates and updates["email"]:
        updates["email"] = str(updates["email"]).lower()
    for field, value in updates.items():
        setattr(instructor, field, value)

    if "is_active" in updates and instructor.user_id is not None:
        member = db.execute(
            select(SchoolMember).where(
                SchoolMember.school_id == ctx.school_id,
                SchoolMember.user_id == instructor.user_id,
            )
        ).scalar_one_or_none()
        if member is not None:
            member.is_active = bool(updates["is_active"])

    try:
        db.commit()
        db.refresh(instructor)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=handle_integrity_error(exc),
        ) from exc
    return _to_instructor_read(db, instructor)


@router.patch(
    "/{instructor_id}/account",
    response_model=InstructorRead,
    summary="Provision/reset instructor login credentials or activate/deactivate access (Owner only)",
)
async def update_instructor_account(
    instructor_id: uuid.UUID,
    payload: InstructorAccountUpdateRequest,
    ctx: Annotated[SchoolContext, Depends(require_school_owner)],
    db: Annotated[Session, Depends(get_db)],
    auth_service: Annotated[SupabaseAuthService, Depends(get_supabase_auth_service)],
) -> InstructorRead:
    instructor = db.execute(
        select(Instructor).where(
            Instructor.id == instructor_id,
            Instructor.school_id == ctx.school_id,
        )
    ).scalar_one_or_none()
    if instructor is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Instructor not found.")

    created_auth_uid: uuid.UUID | None = None
    try:
        if payload.temp_password:
            login_email = str(payload.login_email or instructor.email or "").strip().lower()
            if not login_email:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="A login email is required to provision instructor credentials.",
                )
            created_auth_uid = await _provision_instructor_login(
                db=db,
                auth_service=auth_service,
                ctx=ctx,
                instructor=instructor,
                login_email=login_email,
                temp_password=payload.temp_password,
            )

        if payload.is_active is not None:
            instructor.is_active = payload.is_active
            if instructor.user_id is not None:
                member = db.execute(
                    select(SchoolMember).where(
                        SchoolMember.school_id == ctx.school_id,
                        SchoolMember.user_id == instructor.user_id,
                    )
                ).scalar_one_or_none()
                if member is not None:
                    member.is_active = payload.is_active

        db.commit()
        db.refresh(instructor)
    except SupabaseAuthError as exc:
        db.rollback()
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
    except IntegrityError as exc:
        db.rollback()
        if created_auth_uid is not None:
            await auth_service.admin_delete_user(auth_user_id=str(created_auth_uid))
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=handle_integrity_error(exc),
        ) from exc

    return _to_instructor_read(db, instructor)


@router.delete(
    "/{instructor_id}",
    response_model=MessageResponse,
    summary="Delete an instructor (if no bookings exist)",
)
def delete_instructor(
    instructor_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> MessageResponse:
    instructor = db.execute(
        select(Instructor).where(
            Instructor.id == instructor_id,
            Instructor.school_id == ctx.school_id,
        )
    ).scalar_one_or_none()
    if instructor is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Instructor not found.")
    try:
        db.delete(instructor)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Instructor has associated bookings. Deactivate them instead.",
        ) from exc
    return MessageResponse(message="Instructor deleted.")
