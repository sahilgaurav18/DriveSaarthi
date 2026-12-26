"""Lesson booking conflict detection, operating-window validation, and lifecycle billing rules."""

from __future__ import annotations

import uuid
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.base import BookingStatus, InvoiceStatus
from app.models.booking import Booking
from app.models.course import Course
from app.models.instructor import Instructor
from app.models.payment import Invoice
from app.models.school import School
from app.models.student import Enrollment
from app.services.financials import calculate_fee_breakdown
from app.services.payments import generate_doc_number

ACTIVE_BOOKING_STATUSES: tuple[str, ...] = (
    BookingStatus.SCHEDULED.value,
    BookingStatus.CONFIRMED.value,
    BookingStatus.IN_PROGRESS.value,
)

WEEKDAY_ABBR = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")


class BookingConflictError(Exception):
    """Raised when a booking overlaps an existing slot or exceeds capacity."""

    def __init__(self, detail: str) -> None:
        self.detail = detail
        super().__init__(detail)


class BookingRuleError(Exception):
    """Raised when a booking violates school hours, shift, or instructor preference rules."""

    def __init__(self, detail: str) -> None:
        self.detail = detail
        super().__init__(detail)


def ensure_utc(dt: datetime) -> datetime:
    """Normalize naive datetimes to UTC (consistent across SQLite and PostgreSQL)."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def get_school_tz(school: School) -> ZoneInfo:
    try:
        return ZoneInfo(school.operating_timezone or "Asia/Kolkata")
    except ZoneInfoNotFoundError:
        return ZoneInfo("Asia/Kolkata")


def _parse_hhmm(raw: object) -> time | None:
    if not isinstance(raw, str) or ":" not in raw:
        return None
    parts = raw.strip().split(":")
    try:
        return time(int(parts[0]), int(parts[1]))
    except (ValueError, IndexError):
        return None


def validate_school_hours_and_shift(
    *,
    school: School,
    instructor: Instructor,
    scheduled_start: datetime,
    scheduled_end: datetime,
    preferred_instructor_gender: str | None = None,
) -> None:
    """Enforce school operating hours (default 6 AM–8 PM IST), shift window, working days & gender preference."""
    start_utc = ensure_utc(scheduled_start)
    end_utc = ensure_utc(scheduled_end)
    if end_utc <= start_utc:
        raise BookingRuleError("scheduled_end must be after scheduled_start.")

    tz = get_school_tz(school)
    start_local = start_utc.astimezone(tz)
    end_local = end_utc.astimezone(tz)

    if start_local.date() != end_local.date():
        raise BookingRuleError("A driving lesson must start and end on the same calendar day.")

    open_hour = int(school.lesson_open_hour)
    close_hour = int(school.lesson_close_hour)
    open_bound = time(open_hour, 0)
    close_bound = time(close_hour, 0) if close_hour < 24 else time(23, 59, 59)

    if start_local.time() < open_bound or end_local.time() > close_bound:
        raise BookingRuleError(
            f"Lessons are only permitted between {open_hour:02d}:00 and {close_hour:02d}:00 ({tz.key})."
        )

    if preferred_instructor_gender:
        pref = preferred_instructor_gender.strip().lower()
        if pref not in ("any", "unspecified") and (instructor.gender or "").lower() != pref:
            raise BookingRuleError(
                f"Selected instructor does not match requested preference ({pref})."
            )

    wh = instructor.working_hours if isinstance(instructor.working_hours, dict) else None
    if wh:
        days = wh.get("days")
        if isinstance(days, list) and days:
            norm_days = {str(d).strip()[:3].lower() for d in days}
            weekday_key = WEEKDAY_ABBR[start_local.weekday()].lower()
            if weekday_key not in norm_days:
                raise BookingRuleError(
                    f"Instructor {instructor.full_name} does not work on {WEEKDAY_ABBR[start_local.weekday()]}."
                )

        shift_start = _parse_hhmm(wh.get("shift_start"))
        shift_end = _parse_hhmm(wh.get("shift_end"))
        if shift_start is not None and shift_end is not None:
            if start_local.time() < shift_start or end_local.time() > shift_end:
                raise BookingRuleError(
                    f"Slot is outside instructor {instructor.full_name}'s shift "
                    f"({shift_start.strftime('%H:%M')}–{shift_end.strftime('%H:%M')})."
                )


def is_exclusion_violation(exc: IntegrityError) -> bool:
    """Detect PostgreSQL EXCLUDE USING gist constraint violations reliably."""
    msg = str(getattr(exc, "orig", exc))
    return (
        "excl_bookings_no_instructor_overlap" in msg
        or "excl_bookings_no_vehicle_overlap" in msg
        or "excl_bookings_no_student_overlap" in msg
        or "ExclusionViolation" in type(getattr(exc, "orig", exc)).__name__
    )


def check_booking_conflicts(
    db: Session,
    *,
    school_id: uuid.UUID,
    student_id: uuid.UUID,
    instructor_id: uuid.UUID,
    vehicle_id: uuid.UUID | None,
    scheduled_start: datetime,
    scheduled_end: datetime,
    exclude_booking_id: uuid.UUID | None = None,
) -> None:
    """Validate no overlapping active bookings for instructor, vehicle, or student."""
    start = ensure_utc(scheduled_start)
    end = ensure_utc(scheduled_end)
    if end <= start:
        raise BookingConflictError("scheduled_end must be after scheduled_start.")

    def _base_overlap():
        stmt = select(Booking.id).where(
            Booking.school_id == school_id,
            Booking.status.in_(ACTIVE_BOOKING_STATUSES),
            Booking.scheduled_start < end,
            Booking.scheduled_end > start,
        )
        if exclude_booking_id is not None:
            stmt = stmt.where(Booking.id != exclude_booking_id)
        return stmt

    if db.execute(_base_overlap().where(Booking.instructor_id == instructor_id)).first():
        raise BookingConflictError("Selected instructor already has a booking in this time slot.")

    if vehicle_id is not None:
        if db.execute(_base_overlap().where(Booking.vehicle_id == vehicle_id)).first():
            raise BookingConflictError("Selected vehicle is already booked in this time slot.")

    if db.execute(_base_overlap().where(Booking.student_id == student_id)).first():
        raise BookingConflictError("Student already has a booking in this time slot.")

    # Enforce instructor's daily lesson limit.
    instructor = db.get(Instructor, instructor_id)
    if instructor is not None:
        day_start = datetime.combine(start.date(), time.min, tzinfo=timezone.utc)
        day_end = datetime.combine(start.date(), time.max, tzinfo=timezone.utc)
        count_stmt = select(func.count(Booking.id)).where(
            Booking.school_id == school_id,
            Booking.instructor_id == instructor_id,
            Booking.status.in_(ACTIVE_BOOKING_STATUSES),
            Booking.scheduled_start >= day_start,
            Booking.scheduled_start <= day_end,
        )
        if exclude_booking_id is not None:
            count_stmt = count_stmt.where(Booking.id != exclude_booking_id)
        daily_count = db.execute(count_stmt).scalar_one()
        if daily_count >= instructor.max_daily_lessons:
            raise BookingConflictError(
                f"Instructor has reached their maximum limit of {instructor.max_daily_lessons} lessons for this day."
            )


def lock_booking(db: Session, booking_id: uuid.UUID, school_id: uuid.UUID) -> Booking | None:
    """Fetch a booking row, acquiring SELECT ... FOR UPDATE on PostgreSQL."""
    stmt = select(Booking).where(Booking.id == booking_id, Booking.school_id == school_id)
    if db.bind is not None and db.bind.dialect.name == "postgresql":
        stmt = stmt.with_for_update()
    return db.execute(stmt).scalar_one_or_none()


def lock_invoice(db: Session, invoice_id: uuid.UUID | None, school_id: uuid.UUID) -> Invoice | None:
    """Fetch an invoice row, acquiring SELECT ... FOR UPDATE on PostgreSQL."""
    if invoice_id is None:
        return None
    stmt = select(Invoice).where(Invoice.id == invoice_id, Invoice.school_id == school_id)
    if db.bind is not None and db.bind.dialect.name == "postgresql":
        stmt = stmt.with_for_update()
    return db.execute(stmt).scalar_one_or_none()


def lock_enrollment(db: Session, enrollment_id: uuid.UUID | None) -> Enrollment | None:
    """Fetch an enrollment row, acquiring SELECT ... FOR UPDATE on PostgreSQL."""
    if enrollment_id is None:
        return None
    stmt = select(Enrollment).where(Enrollment.id == enrollment_id)
    if db.bind is not None and db.bind.dialect.name == "postgresql":
        stmt = stmt.with_for_update()
    return db.execute(stmt).scalar_one_or_none()


_lock_invoice = lock_invoice
_lock_enrollment = lock_enrollment


def compute_remaining_lessons(enrollment: Enrollment, course: Course | None) -> int:
    """Remaining included course lessons (extra lessons never corrupt this balance)."""
    if course is None:
        return 0
    consumed = max(0, int(enrollment.completed_lessons) + int(enrollment.lesson_balance_adjusted))
    return max(0, int(course.total_lessons) - consumed)


def cancel_unpaid_extra_lesson_invoice(
    db: Session,
    *,
    booking: Booking,
    enrollment: Enrollment | None,
    locked_invoice: Invoice | None = None,
) -> bool:
    """Cancel an unpaid extra-lesson invoice (e.g., early cancel/delete) without mutating paid invoices."""
    if booking.extra_invoice_id is None:
        return False
    existing = locked_invoice if locked_invoice is not None else lock_invoice(db, booking.extra_invoice_id, booking.school_id)
    if existing is None or existing.status == InvoiceStatus.CANCELLED.value:
        return False
    if Decimal(str(existing.amount_paid)) > Decimal("0.00"):
        return False
    existing.status = InvoiceStatus.CANCELLED.value
    existing.balance_due = Decimal("0.00")
    if enrollment is not None:
        enrollment.extra_lessons_charged = max(0, int(enrollment.extra_lessons_charged) - 1)
    return True


def ensure_extra_lesson_invoice(
    db: Session,
    *,
    booking: Booking,
    enrollment: Enrollment,
    school: School,
) -> Invoice:
    """Create (or reopen if cancelled unpaid) a GST-exclusive extra-lesson invoice (idempotent per booking)."""
    if booking.extra_invoice_id is not None:
        existing = _lock_invoice(db, booking.extra_invoice_id, school.id)
        if existing is not None:
            if (
                existing.status == InvoiceStatus.CANCELLED.value
                and Decimal(str(existing.amount_paid)) == Decimal("0.00")
            ):
                total = Decimal(str(existing.total_amount)).quantize(Decimal("0.01"))
                existing.balance_due = total
                existing.status = InvoiceStatus.ISSUED.value if total > 0 else InvoiceStatus.PAID.value
                enrollment.extra_lessons_charged = int(enrollment.extra_lessons_charged) + 1
            return existing

    bd = calculate_fee_breakdown(
        base_fee=school.extra_lesson_fee,
        discount_amount=Decimal("0.00"),
        gst_rate=school.default_gst_rate,
        govt_fee=Decimal("0.00"),
        is_interstate=False,
    )
    invoice = Invoice(
        school_id=school.id,
        student_id=booking.student_id,
        enrollment_id=enrollment.id,
        invoice_number=generate_doc_number("INVX"),
        subtotal=bd.base_fee,
        discount_amount=bd.discount_amount,
        tax_amount=bd.total_tax,
        total_amount=bd.total_payable,
        amount_paid=Decimal("0.00"),
        balance_due=bd.total_payable,
        due_date=date.today() + timedelta(days=7),
        gst_rate=bd.gst_rate,
        cgst_amount=bd.cgst_amount,
        sgst_amount=bd.sgst_amount,
        igst_amount=bd.igst_amount,
        govt_fee=bd.govt_fee,
        is_interstate=False,
        status=InvoiceStatus.ISSUED.value if bd.total_payable > 0 else InvoiceStatus.PAID.value,
        notes=f"Extra driving lesson fee (booking {booking.id}; GST-exclusive base {bd.base_fee} + {bd.gst_rate}% GST).",
    )
    db.add(invoice)
    db.flush()
    booking.extra_invoice_id = invoice.id
    enrollment.extra_lessons_charged = int(enrollment.extra_lessons_charged) + 1
    return invoice


def prepare_new_booking_billing(
    db: Session,
    *,
    booking: Booking,
    enrollment: Enrollment | None,
    school: School,
) -> Invoice | None:
    """Flag trial vs extra lesson on creation. Scheduled bookings NEVER consume course lessons."""
    if booking.is_trial:
        booking.counts_toward_course = False
        booking.is_extra_lesson = False
        booking.lesson_counted = False
        return None

    if enrollment is None:
        booking.counts_toward_course = False
        return None

    course = db.get(Course, enrollment.course_id)
    if course is None:
        return None

    # Count only consumed lessons (completed + late-cancelled); never count scheduled bookings.
    if compute_remaining_lessons(enrollment, course) == 0:
        booking.is_extra_lesson = True
        booking.counts_toward_course = False
        booking.lesson_counted = False
        return ensure_extra_lesson_invoice(db, booking=booking, enrollment=enrollment, school=school)

    booking.is_extra_lesson = False
    booking.counts_toward_course = True
    booking.lesson_counted = False
    return None


def apply_booking_status_transition(
    db: Session,
    *,
    booking: Booking,
    previous_status: str,
    new_status: str,
    school: School,
    actor_user_id: uuid.UUID,
    now_utc: datetime | None = None,
    slot_changed: bool = False,
) -> Invoice | None:
    """Atomically & idempotently apply or reverse lesson countdown and late-cancel/extra billing."""
    current_time = ensure_utc(now_utc or datetime.now(timezone.utc))
    enrollment = _lock_enrollment(db, booking.enrollment_id)
    course = db.get(Course, enrollment.course_id) if enrollment is not None else None

    # 1. Reverse prior course deduction cleanly when transitioning away from completed/late-cancel
    #    or when a cancelled booking is rescheduled to a new slot.
    if booking.lesson_counted and not booking.is_extra_lesson and enrollment is not None:
        if previous_status == BookingStatus.COMPLETED.value and new_status != previous_status:
            enrollment.completed_lessons = max(0, int(enrollment.completed_lessons) - 1)
            booking.lesson_counted = False
        elif (
            previous_status == BookingStatus.CANCELLED.value
            and booking.late_cancel_charged
            and (new_status != previous_status or slot_changed)
        ):
            enrollment.lesson_balance_adjusted = max(0, int(enrollment.lesson_balance_adjusted) - 1)
            booking.late_cancel_charged = False
            booking.lesson_counted = False

    # 2. Apply new status rules.
    booking.status = new_status

    if new_status == BookingStatus.CANCELLED.value:
        if previous_status != BookingStatus.CANCELLED.value:
            booking.cancelled_by_id = actor_user_id
            booking.cancelled_at = current_time
        effective_cancel_time = (
            ensure_utc(booking.cancelled_at)
            if previous_status == BookingStatus.CANCELLED.value and booking.cancelled_at is not None
            else current_time
        )

        if booking.is_trial or enrollment is None:
            booking.late_cancel_charged = False
            booking.counts_toward_course = False
            return None

        time_until_start = ensure_utc(booking.scheduled_start) - effective_cancel_time
        late_window = timedelta(hours=int(school.late_cancel_hours))
        if time_until_start < late_window:
            if booking.is_extra_lesson:
                booking.late_cancel_charged = True
                booking.counts_toward_course = False
                return ensure_extra_lesson_invoice(
                    db, booking=booking, enrollment=enrollment, school=school
                )
            if not booking.lesson_counted:
                if course is not None and compute_remaining_lessons(enrollment, course) == 0:
                    # Course balance already exhausted -> bill separately without corrupting course balance.
                    booking.is_extra_lesson = True
                    booking.late_cancel_charged = True
                    booking.counts_toward_course = False
                    return ensure_extra_lesson_invoice(
                        db, booking=booking, enrollment=enrollment, school=school
                    )
                booking.late_cancel_charged = True
                booking.counts_toward_course = True
                booking.lesson_counted = True
                enrollment.lesson_balance_adjusted = int(enrollment.lesson_balance_adjusted) + 1
        else:
            booking.late_cancel_charged = False
            booking.counts_toward_course = False
            if booking.is_extra_lesson:
                cancel_unpaid_extra_lesson_invoice(db, booking=booking, enrollment=enrollment)
        return None

    if new_status == BookingStatus.COMPLETED.value:
        if booking.is_trial or enrollment is None:
            booking.counts_toward_course = False
            return None

        if booking.is_extra_lesson:
            booking.counts_toward_course = False
            return ensure_extra_lesson_invoice(db, booking=booking, enrollment=enrollment, school=school)

        if not booking.lesson_counted:
            if course is not None and compute_remaining_lessons(enrollment, course) == 0:
                # Course balance already exhausted at completion time -> bill separately as extra lesson.
                booking.is_extra_lesson = True
                booking.counts_toward_course = False
                return ensure_extra_lesson_invoice(db, booking=booking, enrollment=enrollment, school=school)
            enrollment.completed_lessons = int(enrollment.completed_lessons) + 1
            booking.counts_toward_course = True
            booking.lesson_counted = True
        return None

    # Scheduled / Confirmed / In-Progress / No-Show never consume course lessons.
    if new_status in ACTIVE_BOOKING_STATUSES:
        booking.cancelled_at = None
        booking.cancelled_by_id = None
        booking.late_cancel_charged = False
        if booking.is_extra_lesson and enrollment is not None:
            if previous_status == BookingStatus.CANCELLED.value:
                ensure_extra_lesson_invoice(db, booking=booking, enrollment=enrollment, school=school)
            booking.counts_toward_course = False
        else:
            booking.counts_toward_course = not booking.is_trial
    return None
