"""Driving school registration, profile management, and member RBAC routes."""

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
from app.models.school import School, SchoolMember
from app.models.user import User
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.school import (
    SchoolAdminUpdate,
    SchoolCreate,
    SchoolMemberCreate,
    SchoolMemberRead,
    SchoolMemberUpdate,
    SchoolRead,
    SchoolUpdate,
)

router = APIRouter(prefix="/schools", tags=["Driving Schools"])


def _slugify(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return slug[:110] or f"school-{uuid.uuid4().hex[:8]}"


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
    return [
        SchoolMemberRead(
            id=member.id,
            school_id=member.school_id,
            user_id=member.user_id,
            user_email=user.email,
            user_full_name=user.full_name,
            role=UserRole(member.role),
            is_active=member.is_active,
            joined_at=member.joined_at,
        )
        for member, user in rows
    ]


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

    return SchoolMemberRead(
        id=member.id,
        school_id=member.school_id,
        user_id=user.id,
        user_email=user.email,
        user_full_name=user.full_name,
        role=UserRole(member.role),
        is_active=member.is_active,
        joined_at=member.joined_at,
    )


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
    return SchoolMemberRead(
        id=member.id,
        school_id=member.school_id,
        user_id=member.user_id,
        user_email=user.email if user else None,
        user_full_name=user.full_name if user else None,
        role=UserRole(member.role),
        is_active=member.is_active,
        joined_at=member.joined_at,
    )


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
