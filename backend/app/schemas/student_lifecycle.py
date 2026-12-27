"""Lifecycle fields added to the existing Student API representation."""

from typing import Literal

from pydantic import Field

from app.schemas.student import StudentCreate as BaseStudentCreate
from app.schemas.student import StudentRead as BaseStudentRead
from app.schemas.student import StudentUpdate as BaseStudentUpdate


class StudentCreate(BaseStudentCreate):
    status: Literal["inquiry"] = "inquiry"
    batch_name: str | None = Field(default=None, max_length=120)
    section: str | None = Field(default=None, max_length=80)


class StudentUpdate(BaseStudentUpdate):
    batch_name: str | None = Field(default=None, max_length=120)
    section: str | None = Field(default=None, max_length=80)


class StudentRead(BaseStudentRead):
    admission_status: str
    batch_name: str | None = None
    section: str | None = None
