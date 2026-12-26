"""Driving school tenant and school membership models."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import (
    Base,
    SubscriptionStatus,
    TimestampMixin,
    UserRole,
    UUIDPrimaryKeyMixin,
    utcnow,
)

if TYPE_CHECKING:
    from app.models.user import User


class School(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Multi-tenant driving school business entity."""

    __tablename__ = "schools"
    __table_args__ = (
        CheckConstraint(
            "subscription_status IN ('trial', 'active', 'past_due', 'suspended', 'cancelled')",
            name="subscription_status_valid",
        ),
    )

    name: Mapped[str] = mapped_column(String(200), nullable=False)
    slug: Mapped[str] = mapped_column(String(120), unique=True, nullable=False, index=True)
    registration_number: Mapped[str | None] = mapped_column(String(100), nullable=True)
    rto_code: Mapped[str | None] = mapped_column(String(40), nullable=True)
    email: Mapped[str | None] = mapped_column(String(320), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    address: Mapped[str | None] = mapped_column(Text, nullable=True)
    city: Mapped[str | None] = mapped_column(String(120), nullable=True)
    state: Mapped[str | None] = mapped_column(String(120), nullable=True)
    pincode: Mapped[str | None] = mapped_column(String(20), nullable=True)
    country: Mapped[str] = mapped_column(String(80), default="India", nullable=False)
    subscription_plan: Mapped[str] = mapped_column(String(50), default="starter", nullable=False)
    subscription_status: Mapped[str] = mapped_column(
        String(30),
        default=SubscriptionStatus.TRIAL.value,
        nullable=False,
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False, index=True)

    members: Mapped[list[SchoolMember]] = relationship(
        "SchoolMember",
        back_populates="school",
        cascade="all, delete-orphan",
    )

    def __repr__(self) -> str:
        return f"<School id={self.id} slug={self.slug!r}>"


class SchoolMember(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Associates a User with a Driving School and defines their tenant-scoped role."""

    __tablename__ = "school_members"
    __table_args__ = (
        UniqueConstraint("school_id", "user_id", name="uq_school_members_school_user"),
        CheckConstraint(
            "role IN ('super_admin', 'school_owner', 'staff', 'instructor', 'student')",
            name="member_role_valid",
        ),
        Index("ix_school_members_school_role", "school_id", "role"),
    )

    school_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("schools.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    role: Mapped[str] = mapped_column(
        String(30),
        default=UserRole.STUDENT.value,
        nullable=False,
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    joined_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        nullable=False,
    )
    invited_by_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    school: Mapped[School] = relationship("School", back_populates="members")
    user: Mapped[User] = relationship(
        "User",
        back_populates="memberships",
        foreign_keys=[user_id],
    )

    def __repr__(self) -> str:
        return f"<SchoolMember school_id={self.school_id} user_id={self.user_id} role={self.role!r}>"
