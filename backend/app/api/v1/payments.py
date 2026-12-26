"""Fee invoice and payment management endpoints."""

from __future__ import annotations

import uuid
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import (
    PaginationParams,
    SchoolContext,
    build_paginated,
    get_current_membership,
    get_current_student_record,
    get_pagination,
    require_school_staff,
)
from app.core.database import get_db, handle_integrity_error
from app.models.base import InvoiceStatus, PaymentMethod, PaymentStatus, UserRole, utcnow
from app.models.payment import Invoice, Payment
from app.models.student import Student
from app.schemas.common import PaginatedResponse
from app.schemas.payment import (
    InvoiceCreate,
    InvoiceRead,
    InvoiceUpdate,
    PaymentCreate,
    PaymentRead,
)
from app.services.payments import (
    compute_invoice_totals,
    generate_doc_number,
    recalculate_invoice_balance,
)

router = APIRouter(prefix="/payments", tags=["Fees & Payments"])


@router.get(
    "/invoices",
    response_model=PaginatedResponse[InvoiceRead],
    summary="List student fee invoices",
)
def list_invoices(
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
    pagination: Annotated[PaginationParams, Depends(get_pagination)],
    student_id: uuid.UUID | None = Query(default=None),
    inv_status: InvoiceStatus | None = Query(default=None, alias="status"),
) -> dict:
    filters = [Invoice.school_id == ctx.school_id]
    if ctx.role == UserRole.STUDENT:
        student = get_current_student_record(ctx, db)
        if student is None:
            return build_paginated([], 0, pagination)
        filters.append(Invoice.student_id == student.id)
    elif ctx.role == UserRole.INSTRUCTOR:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Instructors cannot access school billing records.",
        )
    elif student_id is not None:
        filters.append(Invoice.student_id == student_id)

    if inv_status is not None:
        filters.append(Invoice.status == inv_status.value)

    total = db.execute(select(func.count(Invoice.id)).where(*filters)).scalar_one()
    rows = db.execute(
        select(Invoice)
        .where(*filters)
        .order_by(Invoice.created_at.desc())
        .offset(pagination.offset)
        .limit(pagination.page_size)
    ).scalars().all()
    return build_paginated([InvoiceRead.model_validate(i) for i in rows], total, pagination)


@router.post(
    "/invoices",
    response_model=InvoiceRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new fee invoice",
)
def create_invoice(
    payload: InvoiceCreate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> InvoiceRead:
    if not db.execute(
        select(Student.id).where(Student.id == payload.student_id, Student.school_id == ctx.school_id)
    ).first():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")

    total = compute_invoice_totals(payload.subtotal, payload.discount_amount, payload.tax_amount)
    invoice = Invoice(
        school_id=ctx.school_id,
        student_id=payload.student_id,
        enrollment_id=payload.enrollment_id,
        invoice_number=(payload.invoice_number or generate_doc_number("INV")).upper(),
        subtotal=payload.subtotal,
        discount_amount=payload.discount_amount,
        tax_amount=payload.tax_amount,
        total_amount=total,
        amount_paid=Decimal("0.00"),
        balance_due=total,
        due_date=payload.due_date,
        status=InvoiceStatus.ISSUED.value if total > 0 else InvoiceStatus.PAID.value,
        notes=payload.notes,
    )
    db.add(invoice)
    try:
        db.commit()
        db.refresh(invoice)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=handle_integrity_error(exc),
        ) from exc
    return InvoiceRead.model_validate(invoice)


@router.patch(
    "/invoices/{invoice_id}",
    response_model=InvoiceRead,
    summary="Update invoice discount, tax, due date, or status",
)
def update_invoice(
    invoice_id: uuid.UUID,
    payload: InvoiceUpdate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> InvoiceRead:
    invoice = db.execute(
        select(Invoice).where(Invoice.id == invoice_id, Invoice.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if invoice is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invoice not found.")

    if payload.discount_amount is not None:
        invoice.discount_amount = payload.discount_amount
    if payload.tax_amount is not None:
        invoice.tax_amount = payload.tax_amount
    if payload.due_date is not None:
        invoice.due_date = payload.due_date
    if payload.notes is not None:
        invoice.notes = payload.notes
    if payload.status is not None:
        invoice.status = payload.status.value

    invoice.total_amount = compute_invoice_totals(
        invoice.subtotal, invoice.discount_amount, invoice.tax_amount
    )
    recalculate_invoice_balance(db, invoice)
    db.commit()
    db.refresh(invoice)
    return InvoiceRead.model_validate(invoice)


@router.get(
    "",
    response_model=PaginatedResponse[PaymentRead],
    summary="List payment transactions",
)
def list_payments(
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
    pagination: Annotated[PaginationParams, Depends(get_pagination)],
    student_id: uuid.UUID | None = Query(default=None),
    invoice_id: uuid.UUID | None = Query(default=None),
    method: PaymentMethod | None = Query(default=None),
    pay_status: PaymentStatus | None = Query(default=None, alias="status"),
) -> dict:
    filters = [Payment.school_id == ctx.school_id]
    if ctx.role == UserRole.STUDENT:
        student = get_current_student_record(ctx, db)
        if student is None:
            return build_paginated([], 0, pagination)
        filters.append(Payment.student_id == student.id)
    elif ctx.role == UserRole.INSTRUCTOR:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Instructors cannot access payment records.",
        )
    elif student_id is not None:
        filters.append(Payment.student_id == student_id)

    if invoice_id is not None:
        filters.append(Payment.invoice_id == invoice_id)
    if method is not None:
        filters.append(Payment.method == method.value)
    if pay_status is not None:
        filters.append(Payment.status == pay_status.value)

    total = db.execute(select(func.count(Payment.id)).where(*filters)).scalar_one()
    rows = db.execute(
        select(Payment)
        .where(*filters)
        .order_by(Payment.paid_at.desc())
        .offset(pagination.offset)
        .limit(pagination.page_size)
    ).scalars().all()
    return build_paginated([PaymentRead.model_validate(p) for p in rows], total, pagination)


@router.post(
    "",
    response_model=PaymentRead,
    status_code=status.HTTP_201_CREATED,
    summary="Record a fee payment and reconcile linked invoice balance",
)
def record_payment(
    payload: PaymentCreate,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> PaymentRead:
    if not db.execute(
        select(Student.id).where(Student.id == payload.student_id, Student.school_id == ctx.school_id)
    ).first():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")

    invoice: Invoice | None = None
    if payload.invoice_id is not None:
        invoice = db.execute(
            select(Invoice).where(
                Invoice.id == payload.invoice_id,
                Invoice.student_id == payload.student_id,
                Invoice.school_id == ctx.school_id,
            )
        ).scalar_one_or_none()
        if invoice is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Invoice not found for this student.",
            )
        if invoice.status == InvoiceStatus.CANCELLED.value:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot record payment against a cancelled invoice.",
            )

    payment = Payment(
        school_id=ctx.school_id,
        student_id=payload.student_id,
        invoice_id=payload.invoice_id,
        receipt_number=(payload.receipt_number or generate_doc_number("RCP")).upper(),
        amount=payload.amount,
        currency=payload.currency.upper(),
        method=payload.method.value,
        status=payload.status.value,
        transaction_reference=payload.transaction_reference,
        paid_at=payload.paid_at or utcnow(),
        recorded_by_id=ctx.user.id,
        notes=payload.notes,
    )
    db.add(payment)
    try:
        db.flush()
        if invoice is not None:
            recalculate_invoice_balance(db, invoice)
        db.commit()
        db.refresh(payment)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=handle_integrity_error(exc),
        ) from exc

    return PaymentRead.model_validate(payment)


@router.get(
    "/{payment_id}",
    response_model=PaymentRead,
    summary="Get payment receipt details",
)
def get_payment(
    payment_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(get_current_membership)],
    db: Annotated[Session, Depends(get_db)],
) -> PaymentRead:
    payment = db.execute(
        select(Payment).where(Payment.id == payment_id, Payment.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if payment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment not found.")
    if ctx.role == UserRole.STUDENT:
        student = get_current_student_record(ctx, db)
        if student is None or payment.student_id != student.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
    elif ctx.role == UserRole.INSTRUCTOR:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
    return PaymentRead.model_validate(payment)
