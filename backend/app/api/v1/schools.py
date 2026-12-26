"""Driving school registration, profile management, Staff provisioning, and member RBAC routes."""

from __future__ import annotations

import re
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import (
    PaginationParams,
    SchoolContext,
    build_paginated,
    get_current_membership,
    get_current_user,
    get_pagination,
    require_school_owner,
    require_super_admin,
)
from app.core.database import get_db, handle_integrity_error
from app.models.base import UserRole
from app.models.owner import Owner
from app.models.school import School, SchoolMember
from app.models.user import User
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.school import (
    MemberAccountUpdateRequest,
    SchoolAdminUpdate,
    SchoolCreate,
    SchoolMemberCreate,
    SchoolMemberRead,
    SchoolMemberUpdate,
    SchoolRead,
    SchoolUpdate,
    StaffCreateRequest,
)
from app.services.supabase_auth import (
    SupabaseAuthError,
    SupabaseAuthService,
    get_supabase_auth_service,
)

router = APIRouter(prefix="/schools", tags=["Driving Schools"])

# Sentinel namespace prefix (all zero top bytes won't collide with real Supabase Auth UUIDv4s).
_PROFILE_ONLY_PREFIX = "00000000-0000-4000-8000-"


def _new_placeholder_auth_uid() -> uuid.UUID:
    return uuid.UUID(f"{_PROFILE_ONLY_PREFIX}{uuid.uuid4().hex[:12]}")


def _is_placeholder_auth_uid(uid: uuid.UUID) -> bool:
    return str(uid).startswith(_PROFILE_ONLY_PREFIX)


def _slugify(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return slug[:110] or f"school-{uuid.uuid4().hex[:8]}"


def _to_member_read(member: SchoolMember, user: User | None) -> SchoolMemberRead:
    return SchoolMemberRead(
        id=member.id,
        school_id=member.school_id,
        user_id=member.user_id,
        user_email=user.email if user else None,
        user_full_name=user.full_name if user else None,
        user_phone=user.phone if user else None,
        role=UserRole(member.role),
        is_active=member.is_active,
        has_login_account=(user is not None and not _is_placeholder_auth_uid(user.auth_user_id)),
        joined_at=member.joined_at,
    )


@router.post(
    "/register",
    response_model=SchoolRead,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new driving school (caller becomes School Owner)",
)
def register_school(
    payload: SchoolCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> SchoolRead:
    slug = payload.slug or _slugify(payload.name)
    if db.execute(select(School.id).where(School.slug == slug)).first():
        slug = f"{slug[:100]}-{uuid.uuid4().hex[:6]}"

    school = School(
        name=payload.name,
        slug=slug,
        registration_number=payload.registration_number,
        rto_code=payload.rto_code,
        email=str(payload.email) if payload.email else None,
        phone=payload.phone,
        address=payload.address,
        city=payload.city,
        state=payload.state,
        pincode=payload.pincode,
        country=payload.country,
    )
    db.add(school)
    try:
        # Ensure caller has an active `public.owner` profile and link school.owner_id atomically.
        owner_profile = db.execute(
            select(Owner).where(Owner.user_id == current_user.auth_user_id)
        ).scalar_one_or_none()
        if owner_profile is None:
            owner_profile = Owner(
                user_id=current_user.auth_user_id,
                full_name=current_user.full_name,
                email=current_user.email,
                phone=current_user.phone or payload.phone or "0000000000",
                address=payload.address,
                business_name=payload.name,
                business_address=payload.address,
                business_phone=payload.phone or current_user.phone,
                is_active=True,
            )
            db.add(owner_profile)
            db.flush()
        school.owner_id = owner_profile.id
        db.flush()
        owner_membership = SchoolMember(
            school_id=school.id,
            user_id=current_user.id,
            role=UserRole.SCHOOL_OWNER.value,
            is_active=True,
            invited_by_id=current_user.id,
        )
        db.add(owner_membership)
        db.commit()
        db.refresh(school)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=handle_integrity_error(exc),
        ) from exc

    return SchoolRead.model_validate(school)


@router.get(
    "/current",
    response_model=SchoolRead,
    summary="Get the active driving school details",
)
def get_current_school(
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
) -> SchoolRead:
    return SchoolRead.model_validate(ctx.school)


@router.patch(
    "/current",
    response_model=SchoolRead,
    summary="Update the active driving school (School Owner or Super Admin)",
)
def update_current_school(
    payload: SchoolUpdate,
    ctx: Annotated[SchoolContext, Depends(require_school_owner)],
    db: Annotated[Session, Depends(get_db)],
) -> SchoolRead:
    updates = payload.model_dump(exclude_unset=True)
    new_open = updates.get("lesson_open_hour", ctx.school.lesson_open_hour)
    new_close = updates.get("lesson_close_hour", ctx.school.lesson_close_hour)
    if new_close <= new_open:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="lesson_close_hour must be greater than lesson_open_hour.",
        )
    if "email" in updates and updates["email"] is not None:
        updates["email"] = str(updates["email"])
    for field, value in updates.items():
        setattr(ctx.school, field, value)
    db.commit()
    db.refresh(ctx.school)
    return SchoolRead.model_validate(ctx.school)


@router.get(
    "/members",
    response_model=list[SchoolMemberRead],
    summary="List members of the active driving school",
)
def list_school_members(
    ctx: Annotated[SchoolContext, Depends(require_school_owner)],
    db: Annotated[Session, Depends(get_db)],
) -> list[SchoolMemberRead]:
    rows = db.execute(
        select(SchoolMember, User)
        .join(User, User.id == SchoolMember.user_id)
        .where(SchoolMember.school_id == ctx.school_id)
        .order_by(SchoolMember.joined_at.asc())
    ).all()
    return [_to_member_read(member, user) for member, user in rows]


@router.post(
    "/staff",
    response_model=SchoolMemberRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create a Staff profile and optionally provision a login account (Owner only)",
)
async def create_staff_account(
    payload: StaffCreateRequest,
    ctx: Annotated[SchoolContext, Depends(require_school_owner)],
    db: Annotated[Session, Depends(get_db)],
    auth_service: Annotated[SupabaseAuthService, Depends(get_supabase_auth_service)],
) -> SchoolMemberRead:
    """Provision a Staff member permanently in PostgreSQL (+ optional Supabase Auth login).

    Security:
      - Role is always locked server-side to `staff`.
      - Passwords are sent directly to Supabase Auth (bcrypt) and never stored locally.
    """
    email = str(payload.email).strip().lower()
    if payload.create_login and (not payload.temp_password or len(payload.temp_password) < 8):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Temporary password must be at least 8 characters when creating login access.",
        )

    existing_user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if existing_user is not None:
        existing_member = db.execute(
            select(SchoolMember).where(
                SchoolMember.school_id == ctx.school_id,
                SchoolMember.user_id == existing_user.id,
            )
        ).scalar_one_or_none()
        if existing_member is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A member with this email already belongs to this driving school.",
            )

    created_auth_uid: uuid.UUID | None = None
    user = existing_user

    if payload.create_login:
        try:
            if user is not None and not _is_placeholder_auth_uid(user.auth_user_id):
                await auth_service.admin_update_user_password(
                    auth_user_id=str(user.auth_user_id),
                    password=payload.temp_password or "",
                )
            else:
                auth_resp = await auth_service.admin_create_user(
                    email=email,
                    password=payload.temp_password or "",
                    full_name=payload.full_name.strip(),
                    phone=payload.phone.strip(),
                )
                raw_id = auth_resp.get("id") or (auth_resp.get("user") or {}).get("id")
                if not raw_id:
                    raise SupabaseAuthError("Supabase Auth did not return a user ID.", 502)
                created_auth_uid = uuid.UUID(str(raw_id))
        except SupabaseAuthError as exc:
            raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    if user is None:
        user = User(
            auth_user_id=created_auth_uid or _new_placeholder_auth_uid(),
            email=email,
            full_name=payload.full_name.strip(),
            phone=payload.phone.strip(),
            is_active=True,
            is_super_admin=False,
        )
        db.add(user)
    else:
        user.full_name = payload.full_name.strip()
        user.phone = payload.phone.strip()
        if created_auth_uid is not None:
            user.auth_user_id = created_auth_uid

    try:
        db.flush()
        member = SchoolMember(
            school_id=ctx.school_id,
            user_id=user.id,
            role=UserRole.STAFF.value,
            is_active=bool(payload.create_login),
            invited_by_id=ctx.user.id,
        )
        db.add(member)
        db.commit()
        db.refresh(member)
        db.refresh(user)
    except IntegrityError as exc:
        db.rollback()
        if created_auth_uid is not None:
            await auth_service.admin_delete_user(auth_user_id=str(created_auth_uid))
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=handle_integrity_error(exc),
        ) from exc

    return _to_member_read(member, user)


@router.post(
    "/members",
    response_model=SchoolMemberRead,
    status_code=status.HTTP_201_CREATED,
    summary="Add an existing DriveSaarthi user to the active driving school",
)
def add_school_member(
    payload: SchoolMemberCreate,
    ctx: Annotated[SchoolContext, Depends(require_school_owner)],
    db: Annotated[Session, Depends(get_db)],
) -> SchoolMemberRead:
    if payload.role == UserRole.SUPER_ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot assign the super_admin role at school level.",
        )

    user = db.execute(
        select(User).where(User.email == str(payload.user_email).lower())
    ).scalar_one_or_none()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No registered user found with that email.",
        )

    member = SchoolMember(
        school_id=ctx.school_id,
        user_id=user.id,
        role=payload.role.value,
        is_active=True,
        invited_by_id=ctx.user.id,
    )
    db.add(member)
    try:
        db.commit()
        db.refresh(member)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="User is already a member of this driving school.",
        ) from exc

    return _to_member_read(member, user)


@router.patch(
    "/members/{member_id}",
    response_model=SchoolMemberRead,
    summary="Update a school member's role or active status",
)
def update_school_member(
    member_id: uuid.UUID,
    payload: SchoolMemberUpdate,
    ctx: Annotated[SchoolContext, Depends(require_school_owner)],
    db: Annotated[Session, Depends(get_db)],
) -> SchoolMemberRead:
    member = db.execute(
        select(SchoolMember).where(
            SchoolMember.id == member_id,
            SchoolMember.school_id == ctx.school_id,
        )
    ).scalar_one_or_none()
    if member is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="School member not found.")

    if payload.role == UserRole.SUPER_ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot assign the super_admin role at school level.",
        )
    if payload.role is not None:
        member.role = payload.role.value
    if payload.is_active is not None:
        member.is_active = payload.is_active

    db.commit()
    db.refresh(member)
    user = db.get(User, member.user_id)
    return _to_member_read(member, user)


@router.patch(
    "/members/{member_id}/account",
    response_model=SchoolMemberRead,
    summary="Activate/deactivate a member or provision/reset their temporary password (Owner only)",
)
async def update_member_account(
    member_id: uuid.UUID,
    payload: MemberAccountUpdateRequest,
    ctx: Annotated[SchoolContext, Depends(require_school_owner)],
    db: Annotated[Session, Depends(get_db)],
    auth_service: Annotated[SupabaseAuthService, Depends(get_supabase_auth_service)],
) -> SchoolMemberRead:
    member = db.execute(
        select(SchoolMember).where(
            SchoolMember.id == member_id,
            SchoolMember.school_id == ctx.school_id,
        )
    ).scalar_one_or_none()
    if member is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="School member not found.")

    user = db.get(User, member.user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Linked user record not found.")

    if payload.temp_password:
        try:
            if _is_placeholder_auth_uid(user.auth_user_id):
                auth_resp = await auth_service.admin_create_user(
                    email=user.email,
                    password=payload.temp_password,
                    full_name=user.full_name,
                    phone=user.phone,
                )
                raw_id = auth_resp.get("id") or (auth_resp.get("user") or {}).get("id")
                if not raw_id:
                    raise SupabaseAuthError("Supabase Auth did not return a user ID.", 502)
                user.auth_user_id = uuid.UUID(str(raw_id))
            else:
                await auth_service.admin_update_user_password(
                    auth_user_id=str(user.auth_user_id),
                    password=payload.temp_password,
                )
        except SupabaseAuthError as exc:
            raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    if payload.is_active is not None:
        if payload.is_active and _is_placeholder_auth_uid(user.auth_user_id):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Provide a temporary password before activating a profile-only account.",
            )
        member.is_active = payload.is_active

    db.commit()
    db.refresh(member)
    db.refresh(user)
    return _to_member_read(member, user)


@router.delete(
    "/members/{member_id}",
    response_model=MessageResponse,
    summary="Remove a member from the active driving school",
)
def remove_school_member(
    member_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(require_school_owner)],
    db: Annotated[Session, Depends(get_db)],
) -> MessageResponse:
    member = db.execute(
        select(SchoolMember).where(
            SchoolMember.id == member_id,
            SchoolMember.school_id == ctx.school_id,
        )
    ).scalar_one_or_none()
    if member is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="School member not found.")
    if member.user_id == ctx.user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Owners cannot remove their own membership.",
        )
    db.delete(member)
    db.commit()
    return MessageResponse(message="School member removed.")


# ---------------------------------------------------------------------------
# Super Admin platform endpoints
# ---------------------------------------------------------------------------


@router.get(
    "",
    response_model=PaginatedResponse[SchoolRead],
    summary="List all driving schools (Super Admin only)",
)
def list_all_schools(
    _admin: Annotated[User, Depends(require_super_admin)],
    db: Annotated[Session, Depends(get_db)],
    pagination: Annotated[PaginationParams, Depends(get_pagination)],
) -> dict:
    total = db.execute(select(func.count(School.id))).scalar_one()
    schools = db.execute(
        select(School)
        .order_by(School.created_at.desc())
        .offset(pagination.offset)
        .limit(pagination.page_size)
    ).scalars().all()
    return build_paginated([SchoolRead.model_validate(s) for s in schools], total, pagination)


@router.patch(
    "/{school_id}/admin",
    response_model=SchoolRead,
    summary="Update a school's subscription or active status (Super Admin only)",
)
def admin_update_school(
    school_id: uuid.UUID,
    payload: SchoolAdminUpdate,
    _admin: Annotated[User, Depends(require_super_admin)],
    db: Annotated[Session, Depends(get_db)],
) -> SchoolRead:
    school = db.get(School, school_id)
    if school is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Driving school not found.")
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(school, field, value.value if hasattr(value, "value") else value)
    db.commit()
    db.refresh(school)
    return SchoolRead.model_validate(school)
