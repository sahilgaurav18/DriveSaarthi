"""Supabase Storage document upload/download schemas."""

from __future__ import annotations

from pydantic import BaseModel, Field


class FileUploadResponse(BaseModel):
    path: str
    bucket: str
    content_type: str
    size_bytes: int
    signed_url: str | None = None


class SignedUrlRequest(BaseModel):
    path: str = Field(min_length=3, max_length=500)
    expires_in: int = Field(default=300, ge=60, le=3600)


class SignedUrlResponse(BaseModel):
    path: str
    signed_url: str
    expires_in: int
