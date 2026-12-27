"""Authentication endpoints integrated with Supabase Auth and local User profiles."""

from __future__ import annotations

import hashlib
import logging
import re
import uuid
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.deps import (
    get_bearer_token,
    get_current_user,
)
from app.core.config import get_settings
from app.core.database import get_db, handle_integrity_error
from app.core.rate_limit import (
    auth_recovery_limiter,
    client_ip,
    student_activation_limiter,
)
from app.models.base import StudentStatus, UserRole, utcnow
from app.models.enquiry import Enquiry
from app.models.invitation import StudentInvitation
from app.models.owner import Owner
from app.models.school import School, SchoolMember
from app.models.student import Student
from app.models.user import User
from app.schemas.auth import (
    AuthTokenResponse,
    ChangePasswordRequest,
    CurrentUserResponse,
    ForgotPasswordRequest,
    LoginRequest,
    OwnerRegisterRequest,
    RefreshTokenRequest,
    RegisterRequest,
    ResetPasswordRequest,
    SchoolMembershipSummary,
    StudentActivateRequest,
    StudentInvitationValidateRequest,
    StudentRegisterRequest,
    UserProfileUpdate,
    UserRead,
)
from app.schemas.common import MessageResponse
from app.services.supabase_auth import (
    SupabaseAuthError,
    SupabaseAuthService,
    get_supabase_auth_service,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _hash_invitation_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _normalize_invitation_token(token: str) -> str:
    normalized = token.strip()
    if len(normalized) < 16 or len(normalized) > 256 or "@" in normalized:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invitation token is invalid.")
    if re.fullmatch(r"[A-Za-z0-9_-]+", normalized) is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invitation token is invalid.")
    return normalized


def _auth_redirect_for_request(request: Request, path: str) -> str | None:
    origin = request.headers.get("origin", "").rstrip("/")
    allowed_origins = {allowed.rstrip("/") for allowed in get_settings().cors_origins}
    return f"{origin}{path}" if origin and origin in allowed_origins else None


def _slugify_school(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return slug[:110] or f"school-{uuid.uuid4().hex[:8]}"


def _load_membership_summaries(db: Session, user_id: uuid.UUID) -> list[SchoolMembershipSummary]:
    rows = db.execute(
        select(
            SchoolMember.id,
            SchoolMember.school_id,
            SchoolMember.role,
            SchoolMember.is_active.label("member_is_active"),
            SchoolMember.joined_at,
            School.name.label("school_name"),
            School.slug.label("school_slug"),
            School.is_active.label("school_is_active"),
        )
        .join(School, School.id == SchoolMember.school_id)
        .where(SchoolMember.user_id == user_id)
        .order_by(SchoolMember.joined_at.desc())
    ).all()
    return [
        SchoolMembershipSummary(
            id=row.id,
            school_id=row.school_id,
            school_name=row.school_name,
            school_slug=row.school_slug,
            role=UserRole(row.role),
            is_active=bool(row.member_is_active and row.school_is_active),
            joined_at=row.joined_at,
        )
        for row in rows
    ]


def _link_verified_student_admission(
    db: Session,
    user: User,
    *,
    email: str,
    email_verified: bool,
) -> bool:
    """Link one approved matching admission after Supabase confirms email ownership."""
    if not email_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Please verify your email address before linking student records.",
        )
    db.query(Enquiry).filter(
        func.lower(Enquiry.email) == email,
        Enquiry.user_id.is_(None),
    ).update({Enquiry.user_id: user.id}, synchronize_session=False)

    statement = select(Student).where(func.lower(Student.email) == email)
    if db.bind is not None and db.bind.dialect.name == "postgresql":
        statement = statement.with_for_update()
    matches = db.execute(statement).scalars().all()
    if not matches:
        return False
    if len(matches) != 1:
        return False

    student = matches[0]
    if student.user_id not in (None, user.id):
        return False
    school = db.get(School, student.school_id)
    if school is None or not school.is_active:
        return False

    member = db.execute(
        select(SchoolMember).where(
            SchoolMember.school_id == student.school_id,
            SchoolMember.user_id == user.id,
        )
    ).scalar_one_or_none()
    if member is not None and member.role != UserRole.STUDENT.value:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account is registered for another school role.",
        )
    student.user_id = user.id
    user.registration_role = UserRole.STUDENT.value
    if member is None:
        db.add(
            SchoolMember(
                school_id=student.school_id,
                user_id=user.id,
                role=UserRole.STUDENT.value,
                is_active=(
                    student.status == StudentStatus.ACTIVE.value
                    and student.admission_status == "admitted"
                ),
            )
        )
    else:
        member.is_active = (
            student.status == StudentStatus.ACTIVE.value
            and student.admission_status == "admitted"
        )
    db.flush()
    return True


def _validate_student_memberships(
    db: Session,
    user: User,
    memberships: list[SchoolMembershipSummary],
) -> None:
    for membership in memberships:
        if membership.role != UserRole.STUDENT:
            continue
        student = db.execute(
            select(Student).where(
                Student.school_id == membership.school_id,
                Student.user_id == user.id,
            )
        ).scalar_one_or_none()
        if student is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your student admission is missing, inactive, or pending school approval.",
            )
        admission_approved = (
            student.status == StudentStatus.ACTIVE.value
            and student.admission_status == "admitted"
        )
        if membership.is_active and not admission_approved:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your student enrollment is pending school approval.",
            )
        if not admission_approved and user.registration_role != UserRole.STUDENT.value:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your student enrollment is pending school approval.",
            )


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
    email = str(payload.email).strip().lower()
    existing = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    try:
        supa_resp = await auth_service.sign_up(
            email=email,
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
        email=email,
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
    "/register-student",
    response_model=AuthTokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a student without automatically assigning a school",
)
async def register_student(
    payload: StudentRegisterRequest,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    auth_service: Annotated[SupabaseAuthService, Depends(get_supabase_auth_service)],
) -> AuthTokenResponse:
    if not payload.terms_accepted:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Terms and conditions must be accepted.")
    email = str(payload.email).strip().lower()
    if db.execute(select(User).where(User.email == email)).scalar_one_or_none() is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists.")
    verification_redirect = _auth_redirect_for_request(request, "/student/login")
    try:
        supa_resp = await auth_service.sign_up(
            email=email,
            password=payload.password,
            full_name=payload.full_name.strip(),
            phone=payload.phone,
            redirect_to=verification_redirect,
        )
    except SupabaseAuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
    user_data = supa_resp.get("user") if isinstance(supa_resp.get("user"), dict) else supa_resp
    raw_sub = user_data.get("id")
    if not raw_sub:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Supabase Auth did not return a user identifier.")
    try:
        auth_uid = uuid.UUID(str(raw_sub))
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Supabase Auth returned an invalid user identifier.") from exc
    identities = user_data.get("identities")
    if isinstance(identities, list) and not identities:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists. Please sign in instead.",
        )
    user = User(
        auth_user_id=auth_uid,
        email=email,
        full_name=payload.full_name.strip(),
        phone=payload.phone,
        registration_role=UserRole.STUDENT.value,
        is_active=True,
        is_super_admin=False,
    )
    db.add(user)
    try:
        db.commit()
        db.refresh(user)
    except IntegrityError as exc:
        db.rollback()
        await _cleanup_orphan_auth_user(auth_service, str(auth_uid))
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=handle_integrity_error(exc)) from exc
    return AuthTokenResponse(
        access_token=None,
        refresh_token=None,
        expires_in=None,
        user=UserRead.model_validate(user),
        memberships=[],
        email_confirmation_required=True,
    )


@router.post(
    "/register-owner",
    response_model=AuthTokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Atomically register a new driving school owner and driving school",
)
async def register_owner(
    payload: OwnerRegisterRequest,
    db: Annotated[Session, Depends(get_db)],
    auth_service: Annotated[SupabaseAuthService, Depends(get_supabase_auth_service)],
) -> AuthTokenResponse:
    """Create a Supabase Auth identity, local User, School, and school_owner membership atomically.

    Security:
      - Never accepts `role`, `is_super_admin`, or `school_id` from the client.
      - Always assigns `UserRole.SCHOOL_OWNER` scoped exclusively to the newly created school.
      - Rolls back both the DB transaction and (best-effort) the Supabase Auth user on failure.
    """
    email = str(payload.email).strip().lower()
    owner_name = payload.owner_name.strip()
    school_name = payload.school_name.strip()
    phone = payload.phone.strip()
    address = payload.address.strip()
    city = payload.city.strip() if payload.city and payload.city.strip() else None

    existing = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    try:
        supa_resp = await auth_service.sign_up(
            email=email,
            password=payload.password,
            full_name=owner_name,
            phone=phone,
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

    # Supabase GoTrue returns empty identities array when email already exists and
    # email confirmation is enabled (anti-enumeration behavior).
    identities = user_data.get("identities")
    if isinstance(identities, list) and len(identities) == 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    slug = _slugify_school(school_name)
    if db.execute(select(School.id).where(School.slug == slug)).first():
        slug = f"{slug[:100]}-{uuid.uuid4().hex[:6]}"

    user = User(
        auth_user_id=auth_uid,
        email=email,
        full_name=owner_name,
        phone=phone,
        is_active=True,
        is_super_admin=False,
    )
    owner_profile = Owner(
        user_id=auth_uid,
        full_name=owner_name,
        email=email,
        phone=phone,
        address=address,
        business_name=school_name,
        business_address=address,
        business_phone=phone,
        is_active=True,
    )
    school = School(
        name=school_name,
        slug=slug,
        email=email,
        phone=phone,
        address=address,
        city=city,
        country="India",
    )

    try:
        db.add(user)
        db.add(owner_profile)
        db.flush()
        school.owner_id = owner_profile.id
        db.add(school)
        db.flush()

        owner_membership = SchoolMember(
            school_id=school.id,
            user_id=user.id,
            role=UserRole.SCHOOL_OWNER.value,
            is_active=True,
            invited_by_id=user.id,
        )
        db.add(owner_membership)
        db.commit()
        db.refresh(user)
        db.refresh(school)
        db.refresh(owner_membership)
    except IntegrityError as exc:
        db.rollback()
        await _cleanup_orphan_auth_user(auth_service, str(auth_uid))
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=handle_integrity_error(exc),
        ) from exc
    except SQLAlchemyError as exc:
        db.rollback()
        await _cleanup_orphan_auth_user(auth_service, str(auth_uid))
        logger.error("Failed to persist owner registration records: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not complete school owner registration. Please try again.",
        ) from exc

    session_data = supa_resp.get("session") if isinstance(supa_resp.get("session"), dict) else supa_resp
    access_token = session_data.get("access_token")
    refresh_token = session_data.get("refresh_token")
    expires_in = session_data.get("expires_in")

    membership_summary = SchoolMembershipSummary(
        id=owner_membership.id,
        school_id=school.id,
        school_name=school.name,
        school_slug=school.slug,
        role=UserRole.SCHOOL_OWNER,
        is_active=owner_membership.is_active and school.is_active,
        joined_at=owner_membership.joined_at,
    )

    return AuthTokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        expires_in=expires_in,
        user=UserRead.model_validate(user),
        memberships=[membership_summary],
        email_confirmation_required=access_token is None,
    )


async def _cleanup_orphan_auth_user(
    auth_service: SupabaseAuthService,
    auth_user_id: str,
) -> None:
    try:
        await auth_service.admin_delete_user(auth_user_id=auth_user_id)
    except Exception:
        logger.warning("Best-effort rollback failed for Supabase Auth user %s", auth_user_id)


@router.post(
    "/forgot-password",
    response_model=MessageResponse,
    summary="Send a password recovery email via Supabase Auth",
)
async def forgot_password(
    payload: ForgotPasswordRequest,
    request: Request,
    auth_service: Annotated[SupabaseAuthService, Depends(get_supabase_auth_service)],
) -> MessageResponse:
    """Trigger Supabase Auth password recovery without leaking whether the email exists."""
    auth_recovery_limiter.check(f"fp:{client_ip(request)}")
    generic = MessageResponse(
        message="If an account exists for this email address, a password reset link has been sent."
    )
    try:
        await auth_service.recover_password(
            email=str(payload.email).strip().lower(),
            redirect_to=_auth_redirect_for_request(request, "/auth/reset-password"),
        )
    except SupabaseAuthError as exc:
        if exc.status_code == 503:
            raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
        logger.info("Password recovery request returned status %s", exc.status_code)
    return generic


@router.post(
    "/resend-verification",
    response_model=MessageResponse,
    summary="Resend a Supabase email verification message",
)
async def resend_verification(
    payload: ForgotPasswordRequest,
    request: Request,
    auth_service: Annotated[SupabaseAuthService, Depends(get_supabase_auth_service)],
) -> MessageResponse:
    auth_recovery_limiter.check(f"ev:{client_ip(request)}")
    generic = MessageResponse(
        message="If an account exists and needs verification, a verification email has been sent."
    )
    try:
        await auth_service.resend_verification(
            email=str(payload.email).strip().lower(),
            redirect_to=_auth_redirect_for_request(request, "/student/login"),
        )
    except SupabaseAuthError as exc:
        if exc.status_code == 503:
            raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
        logger.info("Email verification resend returned status %s", exc.status_code)
    return generic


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
    email_confirmed_at = user_data.get("email_confirmed_at")
    if email_confirmed_at is False or email_confirmed_at == "false":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Please verify your email address before signing in.",
        )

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
        db.flush()

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is inactive.",
        )

    existing_memberships = _load_membership_summaries(db, user.id) if user.id is not None else []
    email_verified = bool(email_confirmed_at or user_data.get("confirmed_at"))
    if not existing_memberships and user.registration_role == UserRole.STUDENT.value:
        if not email_verified:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Please verify your email address before signing in.",
            )
        _link_verified_student_admission(
            db,
            user,
            email=email,
            email_verified=email_verified,
        )

    memberships = _load_membership_summaries(db, user.id) if user.id is not None else []
    _validate_student_memberships(db, user, memberships)
    user.last_login_at = utcnow()
    db.commit()
    db.refresh(user)
    if not memberships:
        memberships = _load_membership_summaries(db, user.id)
    if (
        not any(membership.is_active for membership in memberships)
        and not user.is_super_admin
        and user.registration_role != UserRole.STUDENT.value
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account is pending school enrollment approval or portal access has been disabled.",
        )

    return AuthTokenResponse(
        access_token=supa_resp.get("access_token"),
        refresh_token=supa_resp.get("refresh_token"),
        expires_in=supa_resp.get("expires_in"),
        user=UserRead.model_validate(user),
        memberships=memberships,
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

    memberships = _load_membership_summaries(db, user.id)
    _validate_student_memberships(db, user, memberships)
    return AuthTokenResponse(
        access_token=supa_resp.get("access_token"),
        refresh_token=supa_resp.get("refresh_token"),
        expires_in=supa_resp.get("expires_in"),
        user=UserRead.model_validate(user),
        memberships=memberships,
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
    memberships = _load_membership_summaries(db, current_user.id)
    _validate_student_memberships(db, current_user, memberships)
    return CurrentUserResponse(
        user=UserRead.model_validate(current_user),
        memberships=memberships,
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


@router.post(
    "/change-password",
    response_model=MessageResponse,
    summary="Change the current user's password after verifying current password",
)
async def change_password(
    payload: ChangePasswordRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    auth_service: Annotated[SupabaseAuthService, Depends(get_supabase_auth_service)],
) -> MessageResponse:
    """Re-authenticate with current password before updating via Supabase Admin API."""
    if payload.new_password == payload.current_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be different from your current password.",
        )

    try:
        await auth_service.sign_in_with_password(
            email=current_user.email,
            password=payload.current_password,
        )
    except SupabaseAuthError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED if exc.status_code == 401 else exc.status_code,
            detail="Current password is incorrect." if exc.status_code == 401 else exc.detail,
        ) from exc

    try:
        await auth_service.admin_update_user_password(
            auth_user_id=str(current_user.auth_user_id),
            password=payload.new_password,
        )
    except SupabaseAuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    return MessageResponse(message="Password updated successfully.")


@router.post(
    "/reset-password",
    response_model=MessageResponse,
    summary="Complete password reset using a verified Supabase recovery token",
)
async def reset_password(
    payload: ResetPasswordRequest,
    request: Request,
    auth_service: Annotated[SupabaseAuthService, Depends(get_supabase_auth_service)],
) -> MessageResponse:
    """Verify the short-lived recovery token from Supabase Auth and update password securely."""
    auth_recovery_limiter.check(f"rp:{client_ip(request)}")
    try:
        user_info = await auth_service.get_user_from_access_token(
            access_token=payload.recovery_token.strip()
        )
    except SupabaseAuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    auth_uid = user_info.get("id")
    if not auth_uid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Recovery link is invalid or has expired.",
        )

    try:
        await auth_service.admin_update_user_password(
            auth_user_id=str(auth_uid),
            password=payload.new_password,
        )
    except SupabaseAuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    return MessageResponse(message="Password has been reset successfully. You can now log in.")


@router.post(
    "/student-invitation/validate",
    response_model=dict,
    summary="Validate a student invitation token without consuming it",
)
def validate_student_invitation(
    payload: StudentInvitationValidateRequest,
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    token = _normalize_invitation_token(payload.token)
    invitation = db.execute(
        select(StudentInvitation).where(StudentInvitation.token_hash == _hash_invitation_token(token))
    ).scalar_one_or_none()
    if invitation is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invitation link is invalid.")
    if invitation.used_at is not None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="This invitation link has already been used.")
    expires_at = invitation.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="This invitation link has expired. Ask your driving school for a new invitation.")
    student = db.get(Student, invitation.student_id)
    if student is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Associated student admission record no longer exists.")
    if student.user_id is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This student account has already been activated.")
    return {"valid": True, "email": invitation.email, "full_name": student.full_name, "expires_at": expires_at.isoformat()}


@router.post(
    "/student-activate",
    response_model=MessageResponse,
    status_code=status.HTTP_200_OK,
    summary="Activate an existing student account using a single-use hashed invitation token",
)
async def activate_student_account(
    payload: StudentActivateRequest,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    auth_service: Annotated[SupabaseAuthService, Depends(get_supabase_auth_service)],
) -> MessageResponse:
    """Link a newly created Supabase Auth login to an existing Student record atomically."""
    student_activation_limiter.check(f"sa:{client_ip(request)}")
    token = _normalize_invitation_token(payload.token)
    token_hash = _hash_invitation_token(token)
    now = datetime.now(timezone.utc)

    invitation_stmt = select(StudentInvitation).where(StudentInvitation.token_hash == token_hash)
    if db.bind is not None and db.bind.dialect.name == "postgresql":
        invitation_stmt = invitation_stmt.with_for_update()
    invitation = db.execute(invitation_stmt).scalar_one_or_none()

    if invitation is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invitation link is invalid or expired.",
        )
    if invitation.used_at is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This invitation link has already been used.",
        )
    exp = invitation.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp < now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This invitation link has expired. Ask your driving school for a new invitation.",
        )

    student = db.get(Student, invitation.student_id)
    if student is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Associated student admission record no longer exists.",
        )
    if student.user_id is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This student account has already been activated.",
        )

    existing_user = db.execute(
        select(User).where(User.email == invitation.email.lower())
    ).scalar_one_or_none()
    if existing_user is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists. Please use the login page.",
        )

    try:
        auth_resp = await auth_service.admin_create_user(
            email=invitation.email.lower(),
            password=payload.password,
            full_name=student.full_name,
            phone=student.phone,
        )
    except SupabaseAuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    raw_uid = auth_resp.get("id")
    if not raw_uid:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Authentication service did not return a user identifier.",
        )
    auth_uid = uuid.UUID(str(raw_uid))

    try:
        user = User(
            auth_user_id=auth_uid,
            email=invitation.email.lower(),
            full_name=student.full_name,
            phone=student.phone,
            registration_role=UserRole.STUDENT.value,
            is_active=True,
            is_super_admin=False,
        )
        db.add(user)
        db.flush()

        db.add(
            SchoolMember(
                school_id=invitation.school_id,
                user_id=user.id,
                role=UserRole.STUDENT.value,
                is_active=(
                    student.status == StudentStatus.ACTIVE.value
                    and student.admission_status == "admitted"
                ),
                invited_by_id=invitation.created_by_id,
            )
        )
        student.user_id = user.id
        invitation.used_at = now
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        await _cleanup_orphan_auth_user(auth_service, str(auth_uid))
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=handle_integrity_error(exc),
        ) from exc
    except SQLAlchemyError as exc:
        db.rollback()
        await _cleanup_orphan_auth_user(auth_service, str(auth_uid))
        logger.error("Failed to activate student account: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not complete student activation.",
        ) from exc

    return MessageResponse(
        message="Your student account is activated! You can now sign in on the Login page."
    )
