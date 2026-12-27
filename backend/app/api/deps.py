"""Reusable FastAPI dependencies for authentication, multi-tenancy, and RBAC."""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from typing import Annotated

from fastapi import Depends, Header, HTTPException, Query, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import (
    AuthenticatedClaims,
    AuthenticationError,
    SupabaseJWTVerifier,
    get_jwt_verifier,
)
from app.models.base import StudentStatus, UserRole
from app.models.instructor import Instructor
from app.models.owner import Owner
from app.models.school import School, SchoolMember
from app.models.student import Student
from app.models.user import User

bearer_scheme = HTTPBearer(auto_error=False)


@dataclass(frozen=True, slots=True)
class PaginationParams:
    page: int
    page_size: int

    @property
    def offset(self) -> int:
        return (self.page - 1) * self.page_size


def get_pagination(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=200),
) -> PaginationParams:
    return PaginationParams(page=page, page_size=page_size)


@dataclass(frozen=True, slots=True)
class SchoolContext:
    """Verified server-side tenant + role context for the current request."""

    user: User
    school: School
    membership: SchoolMember | None
    role: UserRole

    @property
    def school_id(self) -> uuid.UUID:
        return self.school.id

    @property
    def is_owner_or_admin(self) -> bool:
        return self.role in (UserRole.SUPER_ADMIN, UserRole.SCHOOL_OWNER)

    @property
    def is_management(self) -> bool:
        return self.role in (UserRole.SUPER_ADMIN, UserRole.SCHOOL_OWNER, UserRole.STAFF)


def _build_school_context(
    db: Session,
    user: User,
    school: School,
    membership: SchoolMember | None,
) -> SchoolContext:
    role = UserRole.SUPER_ADMIN if membership is None else UserRole(membership.role)
    if role == UserRole.STUDENT:
        student = db.execute(
            select(Student.id).where(
                Student.school_id == school.id,
                Student.user_id == user.id,
                Student.status == StudentStatus.ACTIVE.value,
                Student.admission_status == "admitted",
            )
        ).scalar_one_or_none()
        if student is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your student admission is missing, inactive, or pending school approval.",
            )
    return SchoolContext(user=user, school=school, membership=membership, role=role)


def get_bearer_token(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
) -> str:
    """Extract bearer JWT from Authorization header."""
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return credentials.credentials


def get_verified_claims(
    token: Annotated[str, Depends(get_bearer_token)],
    verifier: Annotated[SupabaseJWTVerifier, Depends(get_jwt_verifier)],
) -> AuthenticatedClaims:
    """Cryptographically verify the bearer JWT against Supabase JWKS."""
    try:
        return verifier.verify(token)
    except AuthenticationError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=exc.detail,
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc


def get_current_user(
    claims: Annotated[AuthenticatedClaims, Depends(get_verified_claims)],
    db: Annotated[Session, Depends(get_db)],
) -> User:
    """Resolve the active local User profile strictly from the verified JWT `sub`."""
    user = db.execute(
        select(User).where(User.auth_user_id == claims.sub)
    ).scalar_one_or_none()

    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User profile is not registered. Complete registration first.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is inactive.",
        )
    return user


def require_super_admin(
    current_user: Annotated[User, Depends(get_current_user)],
) -> User:
    """Authorize platform-level Super Admin access."""
    if not current_user.is_super_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Super Admin privileges are required.",
        )
    return current_user


def get_current_membership(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    x_school_id: Annotated[str | None, Header(alias="X-School-Id")] = None,
) -> SchoolContext:
    """Verify and resolve the caller's active membership for a driving school.

    Never trusts a role or school_id from request bodies.
    - If `X-School-Id` header is provided, verifies active membership in DB (or Super Admin).
    - If omitted and user has exactly one active school membership, selects it.
    - If omitted and user has multiple active memberships, returns 400.
    """
    requested_school_id: uuid.UUID | None = None
    if x_school_id:
        try:
            requested_school_id = uuid.UUID(x_school_id.strip())
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid X-School-Id header; expected a valid UUID.",
            ) from exc

    # Super Admin may target any active/existing school via X-School-Id.
    if current_user.is_super_admin and requested_school_id is not None:
        school = db.get(School, requested_school_id)
        if school is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Driving school not found.",
            )
        return _build_school_context(db, current_user, school, None)

    memberships_stmt = (
        select(SchoolMember, School)
        .join(School, School.id == SchoolMember.school_id)
        .where(
            SchoolMember.user_id == current_user.id,
            SchoolMember.is_active.is_(True),
            School.is_active.is_(True),
        )
    )
    if requested_school_id is not None:
        memberships_stmt = memberships_stmt.where(
            SchoolMember.school_id == requested_school_id
        )

    rows = db.execute(memberships_stmt).all()

    if requested_school_id is not None:
        if not rows:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have active membership in the requested driving school.",
            )
        membership, school = rows[0]
        return _build_school_context(db, current_user, school, membership)

    if not rows:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No active driving school membership found. Register or join a school first.",
        )
    if len(rows) > 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Multiple school memberships found. Provide the X-School-Id header.",
        )
    membership, school = rows[0]
    return _build_school_context(db, current_user, school, membership)


def require_school_owner(
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
) -> SchoolContext:
    """Authorize School Owner (or platform Super Admin)."""
    if ctx.role not in (UserRole.SUPER_ADMIN, UserRole.SCHOOL_OWNER):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="School Owner authorization is required.",
        )
    return ctx


def require_school_staff(
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
) -> SchoolContext:
    """Authorize School Owner, Staff/Receptionist, or Super Admin."""
    if ctx.role not in (UserRole.SUPER_ADMIN, UserRole.SCHOOL_OWNER, UserRole.STAFF):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="School management authorization is required.",
        )
    return ctx


def require_instructor(
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
) -> SchoolContext:
    """Authorize Instructor (also permits School Owner / Staff / Super Admin for oversight)."""
    if ctx.role not in (
        UserRole.SUPER_ADMIN,
        UserRole.SCHOOL_OWNER,
        UserRole.STAFF,
        UserRole.INSTRUCTOR,
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Instructor authorization is required.",
        )
    return ctx


def require_student(
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
) -> SchoolContext:
    """Authorize an active Student member in the current driving school."""
    if ctx.role != UserRole.STUDENT:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Student authorization is required.",
        )
    return ctx


def get_current_instructor_record(
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
) -> Instructor | None:
    """Return the Instructor record linked to the current user inside the active school."""
    return db.execute(
        select(Instructor).where(
            Instructor.school_id == ctx.school_id,
            Instructor.user_id == ctx.user.id,
        )
    ).scalar_one_or_none()


def get_current_student_record(
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
) -> Student | None:
    """Return the Student record linked to the current user inside the active school."""
    return db.execute(
        select(Student).where(
            Student.school_id == ctx.school_id,
            Student.user_id == ctx.user.id,
        )
    ).scalar_one_or_none()




def get_current_owner_profile(
    claims: Annotated[AuthenticatedClaims, Depends(get_verified_claims)],
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> Owner:
    """Resolve an authorized active Owner profile from `public.owner` via JWT `sub`."""
    owner = db.execute(
        select(Owner).where(Owner.user_id == claims.sub)
    ).scalar_one_or_none()
    if owner is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Owner profile not found or not authorized for this account.",
        )
    if not owner.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Owner account is inactive.",
        )
    return owner


def get_owner_school_context(
    owner: Annotated[Owner, Depends(get_current_owner_profile)],
    ctx: Annotated[SchoolContext, Depends(require_school_owner)],
) -> tuple[Owner, SchoolContext]:
    """Verify caller has BOTH an active `public.owner` profile AND active school_owner access."""
    if ctx.school.owner_id is not None and ctx.school.owner_id != owner.id and ctx.role != UserRole.SUPER_ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not own the requested driving school.",
        )
    return owner, ctx


def build_paginated(items: list, total: int, pagination: PaginationParams) -> dict:
    """Format standard paginated list response dict."""
    total_pages = (total + pagination.page_size - 1) // pagination.page_size if total else 0
    return {
        "items": items,
        "total": total,
        "page": pagination.page,
        "page_size": pagination.page_size,
        "total_pages": total_pages,
    }
