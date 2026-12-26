"""Shared Pydantic v2 response, pagination, and base schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Generic, TypeVar
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

T = TypeVar("T")


class ORMModel(BaseModel):
    """Base schema configured for SQLAlchemy 2.0 ORM attribute loading."""

    model_config = ConfigDict(from_attributes=True, str_strip_whitespace=True)


class TimestampedRead(ORMModel):
    id: UUID
    created_at: datetime
    updated_at: datetime


class MessageResponse(BaseModel):
    message: str


class PaginatedResponse(BaseModel, Generic[T]):
    items: list[T]
    total: int = Field(ge=0)
    page: int = Field(ge=1)
    page_size: int = Field(ge=1, le=200)
    total_pages: int = Field(ge=0)


class ErrorResponse(BaseModel):
    detail: str
    code: str | None = None
