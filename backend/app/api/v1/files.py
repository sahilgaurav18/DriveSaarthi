"""Supabase Storage document upload, signed URL download, and delete endpoints."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status

from app.api.deps import SchoolContext, get_current_membership, require_school_staff
from app.schemas.common import MessageResponse
from app.schemas.file import FileUploadResponse, SignedUrlRequest, SignedUrlResponse
from app.services.storage import (
    StorageServiceError,
    SupabaseStorageService,
    get_storage_service,
)

router = APIRouter(prefix="/files", tags=["Document Storage"])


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
    summary="Generate a short-lived signed download URL for a tenant document",
)
async def create_signed_download_url(
    payload: SignedUrlRequest,
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    storage: Annotated[SupabaseStorageService, Depends(get_storage_service)],
) -> SignedUrlResponse:
    try:
        signed_url = await storage.create_signed_url(
            school_id=ctx.school_id,
            object_path=payload.path,
            expires_in=payload.expires_in,
        )
    except StorageServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    return SignedUrlResponse(
        path=payload.path,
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
