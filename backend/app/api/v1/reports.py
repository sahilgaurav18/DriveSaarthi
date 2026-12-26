"""Dashboard analytics and reporting endpoints."""

from __future__ import annotations

from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import SchoolContext, require_school_owner, require_school_staff
from app.core.database import get_db
from app.schemas.report import (
    DashboardSummaryResponse,
    ExpiringItem,
    InstructorUtilizationItem,
    RevenueReportResponse,
)
from app.services.reports import (
    build_dashboard_summary,
    build_instructor_utilization,
    build_revenue_report,
    get_expiring_items,
)

router = APIRouter(prefix="/reports", tags=["Analytics & Reports"])


@router.get(
    "/dashboard",
    response_model=DashboardSummaryResponse,
    summary="Get driving school dashboard KPI summary",
)
def get_dashboard_summary(
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> DashboardSummaryResponse:
    return build_dashboard_summary(db, school_id=ctx.school_id)


@router.get(
    "/revenue",
    response_model=RevenueReportResponse,
    summary="Get revenue and outstanding fees report (School Owner / Super Admin)",
)
def get_revenue_report(
    ctx: Annotated[SchoolContext, Depends(require_school_owner)],
    db: Annotated[Session, Depends(get_db)],
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
) -> RevenueReportResponse:
    return build_revenue_report(
        db,
        school_id=ctx.school_id,
        start_date=start_date,
        end_date=end_date,
    )


@router.get(
    "/instructors",
    response_model=list[InstructorUtilizationItem],
    summary="Get instructor lesson utilization and average ratings",
)
def get_instructor_utilization(
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> list[InstructorUtilizationItem]:
    return build_instructor_utilization(db, school_id=ctx.school_id)


@router.get(
    "/expiring",
    response_model=list[ExpiringItem],
    summary="List vehicle docs, instructor licences, and student licences expiring soon",
)
def get_expiring_documents(
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
    within_days: int = Query(default=30, ge=1, le=365),
) -> list[ExpiringItem]:
    return get_expiring_items(db, school_id=ctx.school_id, within_days=within_days)
