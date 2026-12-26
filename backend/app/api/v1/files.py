"""Supabase Storage document upload, signed URL download, and delete endpoints."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import SchoolContext, get_current_membership, require_school_staff
from app.core.database import get_db
from app.models.base import UserRole
from app.models.student import Enrollment, Student
from app.schemas.common import MessageResponse
from app.schemas.file import FileUploadResponse, SignedUrlRequest, SignedUrlResponse
from app.services.storage import (
    StorageServiceError,
    SupabaseStorageService,
    assert_path_belongs_to_school,
    get_storage_service,
)

router = APIRouter(prefix="/files", tags=["Document Storage"])

_SENSITIVE_CATEGORIES = frozenset({"signatures", "id_proofs"})


@router.post(
    "/upload",
    response_model=FileUploadResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload a document or photo to private Supabase Storage",
)
async def upload_file(
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    storage: Annotated[SupabaseStorageService, Depends(get_storage_service)],
    category: str = Form(..., description="student_photos, id_proofs, licences, vehicle_docs, instructor_docs, school_assets"),
    file: UploadFile = File(...),
) -> FileUploadResponse:
    data = await file.read()
    content_type = file.content_type or "application/octet-stream"
    try:
        object_path = await storage.upload_bytes(
            school_id=ctx.school_id,
            category=category,
            filename=file.filename or "document",
            content_type=content_type,
            data=data,
        )
        signed_url = await storage.create_signed_url(
            school_id=ctx.school_id,
            object_path=object_path,
            expires_in=300,
        )
    except StorageServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    return FileUploadResponse(
        path=object_path,
        bucket=storage.bucket,
        content_type=content_type,
        size_bytes=len(data),
        signed_url=signed_url,
    )


@router.post(
    "/signed-url",
    response_model=SignedUrlResponse,
    summary="Generate a short-lived signed download URL for an authorized tenant document",
)
async def create_signed_download_url(
    payload: SignedUrlRequest,
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
    storage: Annotated[SupabaseStorageService, Depends(get_storage_service)],
) -> SignedUrlResponse:
    normalized = payload.path.lstrip("/")
    if "\\" in normalized:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid storage object path.")
    try:
        assert_path_belongs_to_school(ctx.school_id, normalized)
    except StorageServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    parts = normalized.split("/", 2)
    category = parts[1] if len(parts) >= 2 else ""

    if ctx.role == UserRole.INSTRUCTOR and category in _SENSITIVE_CATEGORIES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Instructors are not authorized to access student signatures or ID proofs.",
        )

    if ctx.role == UserRole.STUDENT and category in _SENSITIVE_CATEGORIES:
        student = db.execute(
            select(Student).where(Student.school_id == ctx.school_id, Student.user_id == ctx.user.id)
        ).scalar_one_or_none()
        if student is None:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
        allowed = False
        if category == "id_proofs" and student.id_proof_document_path == normalized:
            allowed = True
        elif category == "signatures":
            owned = db.execute(
                select(Enrollment.id).where(
                    Enrollment.school_id == ctx.school_id,
                    Enrollment.student_id == student.id,
                    Enrollment.signature_document_path == normalized,
                )
            ).first()
            allowed = owned is not None
        if not allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Students may only access their own documents.",
            )

    try:
        signed_url = await storage.create_signed_url(
            school_id=ctx.school_id,
            object_path=normalized,
            expires_in=payload.expires_in,
        )
    except StorageServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    return SignedUrlResponse(
        path=normalized,
        signed_url=signed_url,
        expires_in=payload.expires_in,
    )


@router.delete(
    "",
    response_model=MessageResponse,
    summary="Delete a tenant document from private Supabase Storage",
)
async def delete_file(
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    storage: Annotated[SupabaseStorageService, Depends(get_storage_service)],
    path: str = Query(..., min_length=3, max_length=500),
) -> MessageResponse:
    try:
        await storage.delete_object(school_id=ctx.school_id, object_path=path)
    except StorageServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
    return MessageResponse(message="File deleted.")
