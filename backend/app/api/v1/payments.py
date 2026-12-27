"""Fee invoice, authoritative GST calculation, payment, and immutable adjustment endpoints."""

from __future__ import annotations

import uuid
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Response, status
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
    require_school_owner,
    require_school_staff,
)
from app.core.database import get_db, handle_integrity_error
from app.models.base import (
    EnrollmentStatus,
    InvoiceStatus,
    NotificationCategory,
    NotificationChannel,
    PaymentMethod,
    PaymentStatus,
    StudentStatus,
    UserRole,
    utcnow,
)
from app.models.instructor import Instructor
from app.models.notification import Notification
from app.models.payment import Invoice, Payment
from app.models.payment_adjustment import PaymentAdjustment
from app.models.school import SchoolMember
from app.models.student import Enrollment, Student
from app.schemas.common import PaginatedResponse
from app.services.notifications import create_notification
from app.schemas.payment import (
    FeeBreakdownResponse,
    FeeCalculateRequest,
    InvoiceCreate,
    InvoiceRead,
    InvoiceUpdate,
    PaymentAdjustmentCreate,
    PaymentAdjustmentRead,
    PaymentCreate,
    PaymentRead,
)
from app.services.financials import calculate_fee_breakdown
from app.services.payments import (
    compute_invoice_totals,
    compute_payment_fingerprint,
    generate_doc_number,
    recalculate_invoice_balance,
)

router = APIRouter(prefix="/payments", tags=["Fees & Payments"])


def _notify_once(
    db: Session,
    *,
    school_id: uuid.UUID,
    recipient_user_id: uuid.UUID | None,
    student_id: uuid.UUID | None,
    category: NotificationCategory,
    title: str,
    message: str,
    metadata_json: dict | None = None,
) -> None:
    if recipient_user_id is None and student_id is None:
        return
    filters = [
        Notification.school_id == school_id,
        Notification.category == category.value,
        Notification.title == title,
        Notification.message == message,
    ]
    if recipient_user_id is not None:
        filters.append(Notification.recipient_user_id == recipient_user_id)
    if student_id is not None:
        filters.append(Notification.student_id == student_id)
    if db.execute(select(Notification.id).where(*filters).limit(1)).first() is not None:
        return
    create_notification(
        db,
        school_id=school_id,
        recipient_user_id=recipient_user_id,
        student_id=student_id,
        channel=NotificationChannel.IN_APP,
        category=category,
        title=title,
        message=message,
        metadata_json=metadata_json,
    )


def _sync_paid_enrollment_and_notify(
    db: Session,
    *,
    ctx: SchoolContext,
    payment: Payment,
    invoice: Invoice | None,
) -> None:
    """Keep Student, Instructor, Staff, and Owner synchronized after verified payment."""
    if payment.status != PaymentStatus.COMPLETED.value:
        return

    student = db.execute(
        select(Student).where(
            Student.id == payment.student_id,
            Student.school_id == ctx.school_id,
        )
    ).scalar_one_or_none()
    if student is None:
        return

    _notify_once(
        db,
        school_id=ctx.school_id,
        recipient_user_id=student.user_id,
        student_id=student.id,
        category=NotificationCategory.PAYMENT_DUE,
        title="Payment Confirmed",
        message=(
            f"We verified your payment of ₹{payment.amount:,.2f} "
            f"(Receipt {payment.receipt_number})."
        ),
        metadata_json={"payment_id": str(payment.id), "receipt_number": payment.receipt_number},
    )

    if invoice is None or invoice.enrollment_id is None:
        return
    if invoice.status != InvoiceStatus.PAID.value:
        return

    enrollment = db.execute(
        select(Enrollment).where(
            Enrollment.id == invoice.enrollment_id,
            Enrollment.school_id == ctx.school_id,
            Enrollment.student_id == student.id,
        )
    ).scalar_one_or_none()
    if enrollment is None:
        return

    activated = False
    if (
        enrollment.status == EnrollmentStatus.PAUSED.value
        and student.status == StudentStatus.ACTIVE.value
        and student.admission_status == "admitted"
    ):
        enrollment.status = EnrollmentStatus.ACTIVE.value
        activated = True

    if activated:
        _notify_once(
            db,
            school_id=ctx.school_id,
            recipient_user_id=student.user_id,
            student_id=student.id,
            category=NotificationCategory.GENERAL,
            title="Course Enrollment Activated",
            message=(
                f"Your enrollment for invoice {invoice.invoice_number} is now active. "
                "You can schedule your driving lessons."
            ),
            metadata_json={"enrollment_id": str(enrollment.id), "invoice_id": str(invoice.id)},
        )
        if enrollment.assigned_instructor_id is not None:
            instructor = db.execute(
                select(Instructor).where(
                    Instructor.id == enrollment.assigned_instructor_id,
                    Instructor.school_id == ctx.school_id,
                )
            ).scalar_one_or_none()
            if instructor is not None and instructor.user_id is not None:
                _notify_once(
                    db,
                    school_id=ctx.school_id,
                    recipient_user_id=instructor.user_id,
                    student_id=student.id,
                    category=NotificationCategory.GENERAL,
                    title="New Active Student Assigned",
                    message=(
                        f"{student.full_name} ({student.admission_number}) has an active "
                        "paid enrollment assigned to you."
                    ),
                    metadata_json={"enrollment_id": str(enrollment.id)},
                )
        mgmt_users = db.execute(
            select(SchoolMember.user_id).where(
                SchoolMember.school_id == ctx.school_id,
                SchoolMember.is_active.is_(True),
                SchoolMember.role.in_((UserRole.SCHOOL_OWNER.value, UserRole.STAFF.value)),
            )
        ).scalars().all()
        for uid in mgmt_users:
            if uid == ctx.user.id:
                continue
            _notify_once(
                db,
                school_id=ctx.school_id,
                recipient_user_id=uid,
                student_id=student.id,
                category=NotificationCategory.GENERAL,
                title="Enrollment Activated After Payment",
                message=(
                    f"{student.full_name}'s enrollment is now active following "
                    f"verified payment {payment.receipt_number}."
                ),
                metadata_json={"enrollment_id": str(enrollment.id), "payment_id": str(payment.id)},
            )


@router.post(
    "/calculate",
    response_model=FeeBreakdownResponse,
    summary="Authoritative backend GST (CGST/SGST/IGST) + government fee calculation",
)
def calculate_fees(
    payload: FeeCalculateRequest,
    _ctx: Annotated[SchoolContext, Depends(get_current_membership)],
) -> FeeBreakdownResponse:
    bd = calculate_fee_breakdown(
        base_fee=payload.base_fee,
        discount_amount=payload.discount_amount,
        gst_rate=payload.gst_rate,
        govt_fee=payload.govt_fee,
        is_interstate=payload.is_interstate,
        paid_amount=payload.paid_amount,
    )
    return FeeBreakdownResponse(
        base_fee=bd.base_fee,
        discount_amount=bd.discount_amount,
        taxable_amount=bd.taxable_amount,
        gst_rate=bd.gst_rate,
        is_interstate=bd.is_interstate,
        cgst_amount=bd.cgst_amount,
        sgst_amount=bd.sgst_amount,
        igst_amount=bd.igst_amount,
        total_tax=bd.total_tax,
        govt_fee=bd.govt_fee,
        total_payable=bd.total_payable,
        paid_amount=bd.paid_amount,
        outstanding_amount=bd.outstanding_amount,
    )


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
    summary="Create a new fee invoice with backend-calculated tax breakdown",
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

    if payload.gst_rate is not None:
        bd = calculate_fee_breakdown(
            base_fee=payload.subtotal,
            discount_amount=payload.discount_amount,
            gst_rate=payload.gst_rate,
            govt_fee=payload.govt_fee or Decimal("0.00"),
            is_interstate=payload.is_interstate,
        )
        tax_amount = bd.total_tax
        total = bd.total_payable
        cgst = bd.cgst_amount
        sgst = bd.sgst_amount
        igst = bd.igst_amount
        govt = bd.govt_fee
    else:
        tax_amount = payload.tax_amount
        govt = payload.govt_fee or Decimal("0.00")
        total = compute_invoice_totals(payload.subtotal, payload.discount_amount, tax_amount, govt)
        cgst = sgst = igst = None

    invoice = Invoice(
        school_id=ctx.school_id,
        student_id=payload.student_id,
        enrollment_id=payload.enrollment_id,
        invoice_number=(payload.invoice_number or generate_doc_number("INV")).upper(),
        subtotal=payload.subtotal,
        discount_amount=payload.discount_amount,
        tax_amount=tax_amount,
        gst_rate=payload.gst_rate,
        cgst_amount=cgst,
        sgst_amount=sgst,
        igst_amount=igst,
        govt_fee=govt,
        is_interstate=payload.is_interstate,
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
    inv_stmt = select(Invoice).where(Invoice.id == invoice_id, Invoice.school_id == ctx.school_id)
    if db.bind is not None and db.bind.dialect.name == "postgresql":
        inv_stmt = inv_stmt.with_for_update()
    invoice = db.execute(inv_stmt).scalar_one_or_none()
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
        invoice.subtotal,
        invoice.discount_amount,
        invoice.tax_amount,
        invoice.govt_fee or Decimal("0.00"),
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
    summary="Record a fee payment with authoritative backend tax calculation and optional idempotency",
)
def record_payment(
    payload: PaymentCreate,
    response: Response,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
    idempotency_key_header: Annotated[str | None, Header(alias="Idempotency-Key", max_length=128)] = None,
) -> PaymentRead:
    # Resolve optional idempotency key from header or body (reject mismatch).
    header_key = idempotency_key_header.strip() if idempotency_key_header is not None else None
    body_key = payload.idempotency_key.strip() if payload.idempotency_key is not None else None
    if header_key == "":
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Idempotency-Key header cannot be empty.",
        )
    if body_key == "":
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="idempotency_key cannot be empty.",
        )
    if header_key and body_key and header_key != body_key:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Conflicting Idempotency-Key header and payload idempotency_key.",
        )
    idem_key = header_key or body_key

    # Resolve authoritative financial breakdown before idempotency fingerprinting.
    effective_gst_rate: Decimal | None = None
    if payload.base_amount is not None:
        effective_gst_rate = (
            payload.gst_rate if payload.gst_rate is not None else ctx.school.default_gst_rate
        )
        bd = calculate_fee_breakdown(
            base_fee=payload.base_amount,
            discount_amount=payload.discount_amount,
            gst_rate=effective_gst_rate,
            govt_fee=payload.govt_fee,
            is_interstate=payload.is_interstate,
        )
        final_amount = bd.total_payable
        if final_amount <= Decimal("0.00"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Calculated payable amount must be greater than zero.",
            )
        breakdown_kwargs = {
            "base_amount": bd.base_fee,
            "discount_amount": bd.discount_amount,
            "taxable_amount": bd.taxable_amount,
            "gst_rate": bd.gst_rate,
            "cgst_amount": bd.cgst_amount,
            "sgst_amount": bd.sgst_amount,
            "igst_amount": bd.igst_amount,
            "govt_fee": bd.govt_fee,
            "is_interstate": bd.is_interstate,
        }
    elif payload.amount is not None:
        final_amount = payload.amount.quantize(Decimal("0.01"))
        breakdown_kwargs = {
            "base_amount": final_amount,
            "discount_amount": Decimal("0.00"),
            "taxable_amount": final_amount,
            "gst_rate": Decimal("0.00"),
            "cgst_amount": Decimal("0.00"),
            "sgst_amount": Decimal("0.00"),
            "igst_amount": Decimal("0.00"),
            "govt_fee": payload.govt_fee,
            "is_interstate": payload.is_interstate,
        }
    else:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Provide either base_amount or amount.",
        )

    fingerprint: str | None = None
    if idem_key is not None:
        fingerprint = compute_payment_fingerprint(
            student_id=payload.student_id,
            invoice_id=payload.invoice_id,
            receipt_number=payload.receipt_number,
            amount=payload.amount,
            base_amount=payload.base_amount,
            discount_amount=payload.discount_amount,
            effective_gst_rate=effective_gst_rate,
            govt_fee=payload.govt_fee,
            is_interstate=payload.is_interstate,
            currency=payload.currency,
            method=payload.method.value,
            status=payload.status.value,
            transaction_reference=payload.transaction_reference,
            paid_at=payload.paid_at,
            notes=payload.notes,
        )
        existing = db.execute(
            select(Payment).where(
                Payment.school_id == ctx.school_id,
                Payment.idempotency_key == idem_key,
            )
        ).scalar_one_or_none()
        if existing is not None:
            if existing.request_fingerprint != fingerprint:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Idempotency key has already been used with different payment details.",
                )
            response.status_code = status.HTTP_200_OK
            response.headers["X-Idempotent-Replay"] = "true"
            return PaymentRead.model_validate(existing)

    if not db.execute(
        select(Student.id).where(Student.id == payload.student_id, Student.school_id == ctx.school_id)
    ).first():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")

    invoice: Invoice | None = None
    if payload.invoice_id is not None:
        inv_stmt = select(Invoice).where(
            Invoice.id == payload.invoice_id,
            Invoice.student_id == payload.student_id,
            Invoice.school_id == ctx.school_id,
        )
        if db.bind is not None and db.bind.dialect.name == "postgresql":
            inv_stmt = inv_stmt.with_for_update()
        invoice = db.execute(inv_stmt).scalar_one_or_none()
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
        idempotency_key=idem_key,
        request_fingerprint=fingerprint,
        amount=final_amount,
        currency=payload.currency.upper(),
        method=payload.method.value,
        status=payload.status.value,
        verification_status="verified" if payload.status == PaymentStatus.COMPLETED else "pending",
        transaction_reference=payload.transaction_reference,
        paid_at=payload.paid_at or utcnow(),
        recorded_by_id=ctx.user.id,
        notes=payload.notes,
        **breakdown_kwargs,
    )
    db.add(payment)
    try:
        db.flush()
        if invoice is not None:
            recalculate_invoice_balance(db, invoice)
        _sync_paid_enrollment_and_notify(db, ctx=ctx, payment=payment, invoice=invoice)
        db.commit()
        db.refresh(payment)
    except IntegrityError as exc:
        db.rollback()
        if idem_key is not None:
            existing = db.execute(
                select(Payment).where(
                    Payment.school_id == ctx.school_id,
                    Payment.idempotency_key == idem_key,
                )
            ).scalar_one_or_none()
            if existing is not None:
                if existing.request_fingerprint != fingerprint:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="Idempotency key has already been used with different payment details.",
                    ) from exc
                response.status_code = status.HTTP_200_OK
                response.headers["X-Idempotent-Replay"] = "true"
                return PaymentRead.model_validate(existing)
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=handle_integrity_error(exc),
        ) from exc

    return PaymentRead.model_validate(payment)


@router.get(
    "/{payment_id}/adjustments",
    response_model=list[PaymentAdjustmentRead],
    summary="List immutable refund / reversal / correction audit entries for a payment",
)
def list_payment_adjustments(
    payment_id: uuid.UUID,
    ctx: Annotated[SchoolContext, Depends(require_school_staff)],
    db: Annotated[Session, Depends(get_db)],
) -> list[PaymentAdjustmentRead]:
    payment = db.execute(
        select(Payment).where(Payment.id == payment_id, Payment.school_id == ctx.school_id)
    ).scalar_one_or_none()
    if payment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment not found.")
    rows = (
        db.execute(
            select(PaymentAdjustment)
            .where(
                PaymentAdjustment.payment_id == payment_id,
                PaymentAdjustment.school_id == ctx.school_id,
            )
            .order_by(PaymentAdjustment.created_at.desc())
        )
        .scalars()
        .all()
    )
    return [PaymentAdjustmentRead.model_validate(r) for r in rows]


@router.post(
    "/{payment_id}/adjustments",
    response_model=PaymentAdjustmentRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create an immutable refund, reversal, or correction record (Owner only)",
)
def create_payment_adjustment(
    payment_id: uuid.UUID,
    payload: PaymentAdjustmentCreate,
    ctx: Annotated[SchoolContext, Depends(require_school_owner)],
    db: Annotated[Session, Depends(get_db)],
) -> PaymentAdjustmentRead:
    """Append-only adjustment — never mutates or deletes a completed receipt."""
    pay_stmt = select(Payment).where(Payment.id == payment_id, Payment.school_id == ctx.school_id)
    if db.bind is not None and db.bind.dialect.name == "postgresql":
        pay_stmt = pay_stmt.with_for_update()
    payment = db.execute(pay_stmt).scalar_one_or_none()
    if payment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment not found.")

    if payload.adjustment_type in ("refund", "reversal"):
        already_adjusted = db.execute(
            select(func.coalesce(func.sum(PaymentAdjustment.amount), Decimal("0.00"))).where(
                PaymentAdjustment.payment_id == payment.id,
                PaymentAdjustment.school_id == ctx.school_id,
                PaymentAdjustment.adjustment_type.in_(("refund", "reversal")),
            )
        ).scalar_one()
        remaining = Decimal(str(payment.amount)) - Decimal(str(already_adjusted))
        if payload.amount > remaining:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Adjustment exceeds remaining refundable amount ({remaining:.2f}).",
            )

    adj = PaymentAdjustment(
        school_id=ctx.school_id,
        payment_id=payment.id,
        adjustment_type=payload.adjustment_type,
        amount=payload.amount.quantize(Decimal("0.01")),
        reason=payload.reason.strip(),
        reference_number=payload.reference_number,
        created_by_id=ctx.user.id,
    )
    db.add(adj)
    db.flush()

    if payload.adjustment_type in ("refund", "reversal"):
        total_out = Decimal(str(already_adjusted)) + adj.amount
        if total_out >= Decimal(str(payment.amount)):
            payment.status = PaymentStatus.REFUNDED.value

    if payment.invoice_id is not None:
        inv_stmt = select(Invoice).where(
            Invoice.id == payment.invoice_id,
            Invoice.school_id == ctx.school_id,
        )
        if db.bind is not None and db.bind.dialect.name == "postgresql":
            inv_stmt = inv_stmt.with_for_update()
        invoice = db.execute(inv_stmt).scalar_one_or_none()
        if invoice is not None:
            recalculate_invoice_balance(db, invoice)

    db.commit()
    db.refresh(adj)
    return PaymentAdjustmentRead.model_validate(adj)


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
