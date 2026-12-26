"""Authentication endpoints integrated with Supabase Auth and local User profiles."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import (
    get_bearer_token,
    get_current_user,
)
from app.core.database import get_db, handle_integrity_error
from app.models.base import UserRole, utcnow
from app.models.school import School, SchoolMember
from app.models.user import User
from app.schemas.auth import (
    AuthTokenResponse,
    CurrentUserResponse,
    LoginRequest,
    RefreshTokenRequest,
    RegisterRequest,
    SchoolMembershipSummary,
    UserProfileUpdate,
    UserRead,
)
from app.schemas.common import MessageResponse
from app.services.supabase_auth import (
    SupabaseAuthError,
    SupabaseAuthService,
    get_supabase_auth_service,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _load_membership_summaries(db: Session, user_id: uuid.UUID) -> list[SchoolMembershipSummary]:
    rows = db.execute(
        select(SchoolMember, School)
        .join(School, School.id == SchoolMember.school_id)
        .where(SchoolMember.user_id == user_id)
        .order_by(SchoolMember.joined_at.desc())
    ).all()
    return [
        SchoolMembershipSummary(
            id=member.id,
            school_id=school.id,
            school_name=school.name,
            school_slug=school.slug,
            role=UserRole(member.role),
            is_active=member.is_active and school.is_active,
            joined_at=member.joined_at,
        )
        for member, school in rows
    ]


@router.post(
    "/register",
    response_model=AuthTokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new user account via Supabase Auth",
)
async def register(
    payload: RegisterRequest,
    db: Annotated[Session, Depends(get_db)],
    auth_service: Annotated[SupabaseAuthService, Depends(get_supabase_auth_service)],
) -> AuthTokenResponse:
    """Create a Supabase Auth identity and local User profile.

    Security: never accepts `role`, `is_super_admin`, or `school_id` from the request body.
    """
    existing = db.execute(
        select(User).where(User.email == str(payload.email).lower())
    ).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    try:
        supa_resp = await auth_service.sign_up(
            email=str(payload.email).lower(),
            password=payload.password,
            full_name=payload.full_name,
            phone=payload.phone,
        )
    except SupabaseAuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    user_data = supa_resp.get("user") if isinstance(supa_resp.get("user"), dict) else supa_resp
    raw_sub = user_data.get("id")
    if not raw_sub:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Supabase Auth did not return a user identifier.",
        )
    try:
        auth_uid = uuid.UUID(str(raw_sub))
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Supabase Auth returned an invalid user identifier.",
        ) from exc

    user = User(
        auth_user_id=auth_uid,
        email=str(payload.email).lower(),
        full_name=payload.full_name,
        phone=payload.phone,
        is_active=True,
        is_super_admin=False,
    )
    db.add(user)
    try:
        db.commit()
        db.refresh(user)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=handle_integrity_error(exc),
        ) from exc

    session_data = supa_resp.get("session") if isinstance(supa_resp.get("session"), dict) else supa_resp
    access_token = session_data.get("access_token")
    refresh_token = session_data.get("refresh_token")
    expires_in = session_data.get("expires_in")

    return AuthTokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        expires_in=expires_in,
        user=UserRead.model_validate(user),
        memberships=[],
        email_confirmation_required=access_token is None,
    )


@router.post(
    "/login",
    response_model=AuthTokenResponse,
    summary="Login with email and password via Supabase Auth",
)
async def login(
    payload: LoginRequest,
    db: Annotated[Session, Depends(get_db)],
    auth_service: Annotated[SupabaseAuthService, Depends(get_supabase_auth_service)],
) -> AuthTokenResponse:
    try:
        supa_resp = await auth_service.sign_in_with_password(
            email=str(payload.email).lower(),
            password=payload.password,
        )
    except SupabaseAuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    user_data = supa_resp.get("user") or {}
    raw_sub = user_data.get("id")
    if not raw_sub:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Supabase Auth response missing user identifier.",
        )
    auth_uid = uuid.UUID(str(raw_sub))
    email = (user_data.get("email") or str(payload.email)).lower()

    user = db.execute(select(User).where(User.auth_user_id == auth_uid)).scalar_one_or_none()
    if user is None:
        # First-time local profile sync for a pre-existing Supabase Auth account.
        meta = user_data.get("user_metadata") or {}
        display_name = meta.get("full_name") or email.split("@")[0]
        user = User(
            auth_user_id=auth_uid,
            email=email,
            full_name=str(display_name)[:200],
            phone=meta.get("phone"),
            is_active=True,
            is_super_admin=False,
        )
        db.add(user)

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is inactive.",
        )

    user.last_login_at = utcnow()
    db.commit()
    db.refresh(user)

    return AuthTokenResponse(
        access_token=supa_resp.get("access_token"),
        refresh_token=supa_resp.get("refresh_token"),
        expires_in=supa_resp.get("expires_in"),
        user=UserRead.model_validate(user),
        memberships=_load_membership_summaries(db, user.id),
    )


@router.post(
    "/refresh",
    response_model=AuthTokenResponse,
    summary="Refresh an expired access token using a Supabase refresh token",
)
async def refresh_token(
    payload: RefreshTokenRequest,
    db: Annotated[Session, Depends(get_db)],
    auth_service: Annotated[SupabaseAuthService, Depends(get_supabase_auth_service)],
) -> AuthTokenResponse:
    try:
        supa_resp = await auth_service.refresh_session(refresh_token=payload.refresh_token)
    except SupabaseAuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    user_data = supa_resp.get("user") or {}
    raw_sub = user_data.get("id")
    if not raw_sub:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token response.",
        )
    user = db.execute(
        select(User).where(User.auth_user_id == uuid.UUID(str(raw_sub)))
    ).scalar_one_or_none()
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Account not found or inactive.",
        )

    return AuthTokenResponse(
        access_token=supa_resp.get("access_token"),
        refresh_token=supa_resp.get("refresh_token"),
        expires_in=supa_resp.get("expires_in"),
        user=UserRead.model_validate(user),
        memberships=_load_membership_summaries(db, user.id),
    )


@router.post(
    "/logout",
    response_model=MessageResponse,
    summary="Revoke the current Supabase Auth session",
)
async def logout(
    token: Annotated[str, Depends(get_bearer_token)],
    _current_user: Annotated[User, Depends(get_current_user)],
    auth_service: Annotated[SupabaseAuthService, Depends(get_supabase_auth_service)],
) -> MessageResponse:
    try:
        await auth_service.sign_out(access_token=token)
    except SupabaseAuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
    return MessageResponse(message="Logged out successfully.")


@router.get(
    "/me",
    response_model=CurrentUserResponse,
    summary="Get current authenticated user and school memberships",
)
def get_me(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> CurrentUserResponse:
    return CurrentUserResponse(
        user=UserRead.model_validate(current_user),
        memberships=_load_membership_summaries(db, current_user.id),
    )


@router.patch(
    "/me",
    response_model=UserRead,
    summary="Update current user's profile fields",
)
def update_me(
    payload: UserProfileUpdate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> UserRead:
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(current_user, field, value)
    db.commit()
    db.refresh(current_user)
    return UserRead.model_validate(current_user)
