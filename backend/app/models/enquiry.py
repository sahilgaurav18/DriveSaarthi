"""Enquiry lead and follow-up history models."""

from __future__ import annotations

import uuid
from datetime import date, datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import (
    Base,
    TenantMixin,
    TimestampMixin,
    UUIDPrimaryKeyMixin,
    utcnow,
)


class Enquiry(Base, UUIDPrimaryKeyMixin, TenantMixin, TimestampMixin):
    """Prospective student enquiry tracked through follow-ups and conversion."""

    __tablename__ = "enquiries"
    __table_args__ = (
        CheckConstraint(
            "status IN ('new', 'assigned', 'in_progress', 'responded', 'closed', 'contacted', 'follow_up', 'admission_interested', 'converted', 'lost')",
            name="status_valid",
        ),
        CheckConstraint(
            "owner_approval_status IS NULL OR owner_approval_status IN ('pending', 'approved', 'rejected')",
            name="owner_approval_status_valid",
        ),
        Index("ix_enquiries_school_status", "school_id", "status"),
        Index("ix_enquiries_school_follow_up", "school_id", "follow_up_date"),
        Index("ix_enquiries_school_archived", "school_id", "is_archived"),
    )

    full_name: Mapped[str] = mapped_column(String(200), nullable=False)
    subject: Mapped[str | None] = mapped_column(String(200), nullable=True)
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    phone: Mapped[str] = mapped_column(String(30), nullable=False, index=True)
    email: Mapped[str | None] = mapped_column(String(320), nullable=True)
    source: Mapped[str] = mapped_column(String(60), default="Walk-in", nullable=False)
    interested_course_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("courses.id", ondelete="SET NULL"),
        nullable=True,
    )
    preferred_time: Mapped[str | None] = mapped_column(String(80), nullable=True)
    status: Mapped[str] = mapped_column(String(30), default="new", nullable=False)
    follow_up_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    assigned_staff_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    converted_student_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("students.id", ondelete="SET NULL"),
        nullable=True,
        unique=True,
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_archived: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    owner_approval_status: Mapped[str | None] = mapped_column(String(20), nullable=True)
    owner_approval_reason: Mapped[str | None] = mapped_column(Text, nullable=True)

    follow_up_notes: Mapped[list[EnquiryNote]] = relationship(
        "EnquiryNote",
        back_populates="enquiry",
        cascade="all, delete-orphan",
        order_by="EnquiryNote.created_at.desc()",
    )


class EnquiryNote(Base, UUIDPrimaryKeyMixin, TenantMixin):
    """Immutable follow-up note / interaction history entry for an enquiry."""

    __tablename__ = "enquiry_notes"
    __table_args__ = (
        Index("ix_enquiry_notes_enquiry_created", "enquiry_id", "created_at"),
    )

    enquiry_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("enquiries.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    author_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    note: Mapped[str] = mapped_column(Text, nullable=False)
    is_internal: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    follow_up_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        nullable=False,
    )

    enquiry: Mapped[Enquiry] = relationship("Enquiry", back_populates="follow_up_notes")

