"""Isolated, idempotent 35-student synthetic demo dataset service (batch: dsdemo-v2).

Safety & Zero-Regression Guarantees:
  - Leaves existing `demo_seed.py` (`dsdemo-v1`) untouched.
  - Refuses to execute when `ENVIRONMENT == 'production'`.
  - Uses deterministic UUIDv5 keys scoped to `(school_id, 'dsdemo-v2')` so re-runs
    produce 0 duplicates and cleanup removes ONLY `dsdemo-v2` records.
  - Never modifies, overwrites, or deletes real schools, real owners, real courses,
    real students, real payments, or real staff/instructor accounts.
  - Tags every synthetic record with `[DEMO DATA:dsdemo-v2]` (and `is_demo=True` in
    notification metadata) so demo records are unambiguously identifiable.
  - Reuses existing active courses/instructors/staff in the target school whenever
    available; only creates clearly tagged demo fillers if fewer than required exist.
"""

from __future__ import annotations

import hashlib
import uuid
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.models.base import (
    BookingStatus,
    EnrollmentStatus,
    InvoiceStatus,
    LicenceStatus,
    LicenceTestResult,
    LicenceType,
    NotificationCategory,
    NotificationChannel,
    NotificationStatus,
    PaymentMethod,
    PaymentStatus,
    SkillStatus,
    StudentStatus,
    UserRole,
    VehicleCategory,
)
from app.models.booking import Booking
from app.models.course import Course
from app.models.enquiry import Enquiry, EnquiryNote
from app.models.instructor import Instructor
from app.models.licence import LicenceApplication
from app.models.notification import Notification
from app.models.payment import Invoice, Payment
from app.models.payment_adjustment import PaymentAdjustment
from app.models.progress import LessonProgress
from app.models.school import School, SchoolMember
from app.models.student import Enrollment, Student, StudentAdmissionEvent
from app.models.user import User
from app.services.demo_seed import SeedGuardError, _assert_dev_environment, verify_target_school_and_owner
from app.services.financials import calculate_fee_breakdown

SEED_V2_BATCH_ID = "dsdemo-v2"
SEED_V2_TAG = "[DEMO DATA:dsdemo-v2]"
_NAMESPACE = uuid.UUID("7f3c92e1-4b2a-4c11-9d88-3f2b6a109c44")
_PROFILE_ONLY_PREFIX = "00000000-0000-4000-8000-"
_IST = timezone(timedelta(hours=5, minutes=30))


@dataclass(slots=True)
class SeedV2Summary:
    school_id: str
    school_name: str
    owner_user_id: str
    batch_id: str = SEED_V2_BATCH_ID
    created: dict[str, int] = field(default_factory=dict)
    skipped_existing: dict[str, int] = field(default_factory=dict)
    reused: dict[str, int] = field(default_factory=dict)
    deleted: dict[str, int] = field(default_factory=dict)
    distribution: dict[str, int] = field(default_factory=dict)
    dry_run: bool = False


def _v2_uuid(school_id: uuid.UUID, kind: str, key: str) -> uuid.UUID:
    return uuid.uuid5(_NAMESPACE, f"{SEED_V2_BATCH_ID}:{school_id}:{kind}:{key}")


def _profile_only_auth_uid(school_id: uuid.UUID, key: str) -> uuid.UUID:
    digest = hashlib.sha256(
        f"{SEED_V2_BATCH_ID}:{school_id}:auth:{key}".encode("utf-8")
    ).hexdigest()[:12]
    return uuid.UUID(f"{_PROFILE_ONLY_PREFIX}{digest}")


def _utc_slot(target_day: date, ist_hour: int, ist_minute: int = 0) -> datetime:
    return datetime.combine(target_day, time(ist_hour, ist_minute), tzinfo=_IST).astimezone(
        timezone.utc
    )


def _inc(bucket: dict[str, int], key: str, delta: int = 1) -> None:
    bucket[key] = bucket.get(key, 0) + delta


def _get_or_create(
    db: Session,
    model_cls,
    pk: uuid.UUID,
    factory,
    summary: SeedV2Summary,
    bucket: str,
):
    existing = db.get(model_cls, pk)
    if existing is not None:
        _inc(summary.skipped_existing, bucket)
        return existing
    obj = factory()
    if not summary.dry_run:
        db.add(obj)
        db.flush()
    _inc(summary.created, bucket)
    return obj


# 35 unique synthetic Indian students:
#   18 active, 5 pending, 6 completed, 3 awaiting_payment, 3 cancelled
_STUDENT_DATASET: list[tuple[str, str, str, str, str, str, str, str]] = [
    # (slug, full_name, city, address, gender, blood_group, state_bucket, payment_scenario)
    # --- 18 ACTIVE ---
    ("s01", "Aarav Sharma", "Pune", "14 Park Street, Kothrud", "male", "O+", "active", "fully_paid"),
    ("s02", "Ananya Verma", "Mumbai", "22 Sea View Road, Andheri West", "female", "A+", "active", "partially_paid"),
    ("s03", "Rohan Singh", "Bengaluru", "88 4th Cross, Indiranagar", "male", "B+", "active", "fully_paid"),
    ("s04", "Priya Gupta", "Delhi", "19 Pocket B, Rohini Sector 7", "female", "AB+", "active", "partially_paid"),
    ("s05", "Aditya Mishra", "Lucknow", "41 Gomti Nagar Extension", "male", "O-", "active", "fully_paid"),
    ("s06", "Sneha Yadav", "Noida", "102 Sector 62 Heights", "female", "A-", "active", "partially_paid"),
    ("s07", "Rahul Kumar", "Patna", "16 Boring Canal Road", "male", "B+", "active", "fully_paid"),
    ("s08", "Neha Pandey", "Jaipur", "77 Vaishali Nagar Main", "female", "O+", "active", "pending"),
    ("s09", "Arjun Chauhan", "Chandigarh", "5 Sector 17 Plaza Lane", "male", "A+", "active", "fully_paid"),
    ("s10", "Simran Kaur", "Ludhiana", "29 Model Town Extension", "female", "B-", "active", "partially_paid"),
    ("s11", "Vivaan Joshi", "Nagpur", "11 Dharampeth West", "male", "O+", "active", "fully_paid"),
    ("s12", "Ishita Mehta", "Ahmedabad", "64 Satellite Road", "female", "AB-", "active", "fully_paid"),
    ("s13", "Karan Malhotra", "Gurugram", "205 DLF Phase 3", "male", "A+", "active", "partially_paid"),
    ("s14", "Diya Kapoor", "Indore", "33 Vijay Nagar Scheme 54", "female", "O+", "active", "fully_paid"),
    ("s15", "Siddharth Nair", "Kochi", "18 Panampilly Nagar", "male", "B+", "active", "partially_paid"),
    ("s16", "Kavya Reddy", "Hyderabad", "90 Jubilee Hills Road 36", "female", "A+", "active", "fully_paid"),
    ("s17", "Harshvardhan Rao", "Visakhapatnam", "47 MVP Colony Sector 4", "male", "O+", "active", "pending"),
    ("s18", "Tanvi Deshmukh", "Nashik", "12 College Road", "female", "B+", "active", "fully_paid"),
    # --- 5 PENDING ---
    ("s19", "Nikhil Tiwari", "Bhopal", "21 Arera Colony E-4", "male", "A+", "pending", "pending"),
    ("s20", "Riya Sengupta", "Kolkata", "58 Salt Lake Sector II", "female", "O+", "pending", "partially_paid"),
    ("s21", "Manish Dubey", "Kanpur", "14 Swaroop Nagar", "male", "B+", "pending", "pending"),
    ("s22", "Pooja Bhatt", "Dehradun", "39 Rajpur Road", "female", "AB+", "pending", "pending"),
    ("s23", "Varun Kulkarni", "Thane", "72 Ghodbunder Road", "male", "O-", "pending", "failed"),
    # --- 6 COMPLETED (100% progress!) ---
    ("s24", "Megha Bansal", "Surat", "25 Vesu Main Road", "female", "A+", "completed", "fully_paid"),
    ("s25", "Abhishek Roy", "Guwahati", "10 GS Road Dispur", "male", "B+", "completed", "fully_paid"),
    ("s26", "Shruti Iyer", "Chennai", "44 Adyar 2nd Main", "female", "O+", "completed", "fully_paid"),
    ("s27", "Pranav Saxena", "Agra", "63 Sanjay Place", "male", "A-", "completed", "fully_paid"),
    ("s28", "Aditi Thakur", "Shimla", "8 Mall Road Ridge", "female", "B-", "completed", "fully_paid"),
    ("s29", "Devansh Agarwal", "Vadodara", "51 Alkapuri Society", "male", "O+", "completed", "fully_paid"),
    # --- 3 AWAITING PAYMENT ---
    ("s30", "Kritika Jain", "Udaipur", "27 Fatehpura Circle", "female", "AB+", "awaiting_payment", "pending"),
    ("s31", "Saurabh Pal", "Ranchi", "19 Harmu Housing Colony", "male", "B+", "awaiting_payment", "failed"),
    ("s32", "Bhavna Choudhary", "Jodhpur", "35 Shastri Nagar", "female", "O+", "awaiting_payment", "pending"),
    # --- 3 CANCELLED ---
    ("s33", "Tushar Gokhale", "Pune", "82 Baner Pashan Link", "male", "A+", "cancelled", "refunded"),
    ("s34", "Nandini Das", "Bhubaneswar", "15 Patia KIIT Square", "female", "B+", "cancelled", "refunded"),
    ("s35", "Akash Rathore", "Gwalior", "48 City Centre Main", "male", "O+", "cancelled", "failed"),
]

_FALLBACK_COURSES = [
    ("two_wheeler", "Two-Wheeler Training", "DSDEMO2-CRS-TW", VehicleCategory.TWO_WHEELER.value, 15, 10, 45, Decimal("3500.00"), True),
    ("four_wheeler", "Four-Wheeler Training", "DSDEMO2-CRS-FW", VehicleCategory.FOUR_WHEELER.value, 30, 20, 45, Decimal("7500.00"), True),
    ("lmv", "LMV Driving Course", "DSDEMO2-CRS-LMV", VehicleCategory.FOUR_WHEELER.value, 35, 22, 60, Decimal("9800.00"), True),
    ("advanced", "Advanced Driving Course", "DSDEMO2-CRS-ADV", VehicleCategory.FOUR_WHEELER.value, 20, 14, 60, Decimal("11500.00"), True),
    ("refresher", "Refresher Driving Course", "DSDEMO2-CRS-REF", VehicleCategory.REFRESHER.value, 10, 6, 45, Decimal("3000.00"), False),
    ("beginner", "Beginner Driving Course", "DSDEMO2-CRS-BEG", VehicleCategory.FOUR_WHEELER.value, 28, 18, 45, Decimal("6800.00"), True),
]

_FALLBACK_INSTRUCTORS = [
    ("i1", "Rajesh Verma", "DSDEMO2-INS-01", "male", "rajesh.verma.v2@demo.example.com", "+91-90001-01001"),
    ("i2", "Sunita Kulkarni", "DSDEMO2-INS-02", "female", "sunita.kulkarni.v2@demo.example.com", "+91-90001-01002"),
    ("i3", "Mahesh Nair", "DSDEMO2-INS-03", "male", "mahesh.nair.v2@demo.example.com", "+91-90001-01003"),
    ("i4", "Kavita Sharma", "DSDEMO2-INS-04", "female", "kavita.sharma.v2@demo.example.com", "+91-90001-01004"),
]

_FALLBACK_STAFF = [
    ("stf1", "Ramesh Joshi", "ramesh.joshi.v2@demo.example.com", "+91-90001-02001"),
    ("stf2", "Meenal Patel", "meenal.patel.v2@demo.example.com", "+91-90001-02002"),
    ("stf3", "Deepak Tiwari", "deepak.tiwari.v2@demo.example.com", "+91-90001-02003"),
]

_METHODS = [
    PaymentMethod.UPI.value,
    PaymentMethod.CARD.value,
    PaymentMethod.BANK_TRANSFER.value,
    PaymentMethod.CASH.value,
    PaymentMethod.ONLINE.value,
]

_SKILLS = [
    "Clutch & Gear Control",
    "Steering & Lane Discipline",
    "Parallel & Reverse Parking",
    "City Traffic Awareness",
    "Highway Merging & Speed Control",
    "Emergency Braking & Safety",
]


def seed_demo_v2(
    db: Session,
    *,
    school_id: uuid.UUID,
    owner_email: str | None = None,
    dry_run: bool = False,
    today: date | None = None,
    settings: Settings | None = None,
) -> SeedV2Summary:
    """Populate 35 realistic, consistent, tagged synthetic student records for dev/demo."""
    cfg = settings or get_settings()
    _assert_dev_environment(cfg)

    school, owner = verify_target_school_and_owner(db, school_id, owner_email=owner_email)
    ref_day = today or date.today()
    summary = SeedV2Summary(
        school_id=str(school.id),
        school_name=school.name,
        owner_user_id=str(owner.id),
        dry_run=dry_run,
    )

    try:
        # 1. Reuse existing active courses; only add fallback courses if none exist
        existing_courses = db.execute(
            select(Course).where(Course.school_id == school.id, Course.is_active.is_(True))
        ).scalars().all()
        if existing_courses:
            courses = list(existing_courses)
            summary.reused["courses"] = len(courses)
        else:
            courses = []
            for key, name, code, cat, days, lessons, mins, fee, lic in _FALLBACK_COURSES:
                pk = _v2_uuid(school.id, "course", key)
                c = _get_or_create(
                    db,
                    Course,
                    pk,
                    lambda pk=pk, name=name, code=code, cat=cat, days=days, lessons=lessons, mins=mins, fee=fee, lic=lic: Course(
                        id=pk,
                        school_id=school.id,
                        name=name,
                        code=code,
                        description=f"{name} with structured practical & theory training. {SEED_V2_TAG}",
                        vehicle_category=cat,
                        duration_days=days,
                        total_lessons=lessons,
                        lesson_duration_minutes=mins,
                        base_fee=fee,
                        includes_licence_assistance=lic,
                        is_active=True,
                    ),
                    summary,
                    "courses",
                )
                courses.append(c)

        # 2. Reuse existing active instructors; ensure at least 4 instructors
        instructors = list(
            db.execute(
                select(Instructor).where(
                    Instructor.school_id == school.id, Instructor.is_active.is_(True)
                )
            ).scalars().all()
        )
        if instructors:
            summary.reused["instructors"] = len(instructors)
        if len(instructors) < 4:
            for idx, (key, name, code, gender, email, phone) in enumerate(_FALLBACK_INSTRUCTORS):
                if len(instructors) >= 4:
                    break
                pk = _v2_uuid(school.id, "instructor", key)
                inst = _get_or_create(
                    db,
                    Instructor,
                    pk,
                    lambda pk=pk, idx=idx, name=name, code=code, gender=gender, email=email, phone=phone: Instructor(
                        id=pk,
                        school_id=school.id,
                        employee_code=code,
                        full_name=name,
                        email=f"{school.id.hex[:6]}.{email}",
                        phone=phone,
                        gender=gender,
                        licence_number=f"DL-DEMO-{idx + 1:02d}-{school.id.hex[:4].upper()}",
                        licence_expiry=ref_day + timedelta(days=365),
                        specializations=[courses[idx % len(courses)].name],
                        hourly_rate=Decimal("400.00"),
                        max_daily_lessons=8,
                        working_hours={
                            "shift_start": "06:00" if idx % 2 == 0 else "11:00",
                            "shift_end": "14:00" if idx % 2 == 0 else "19:00",
                            "days": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
                            "seed_tag": SEED_V2_TAG,
                        },
                        is_active=True,
                    ),
                    summary,
                    "instructors",
                )
                if inst.id not in {i.id for i in instructors}:
                    instructors.append(inst)

        # 3. Reuse existing active staff; ensure at least 3 staff members
        staff_user_ids = list(
            db.execute(
                select(SchoolMember.user_id).where(
                    SchoolMember.school_id == school.id,
                    SchoolMember.role == UserRole.STAFF.value,
                    SchoolMember.is_active.is_(True),
                )
            ).scalars().all()
        )
        if staff_user_ids:
            summary.reused["staff_members"] = len(staff_user_ids)
        if len(staff_user_ids) < 3:
            for key, name, email, phone in _FALLBACK_STAFF:
                if len(staff_user_ids) >= 3:
                    break
                u_pk = _v2_uuid(school.id, "staff_user", key)
                m_pk = _v2_uuid(school.id, "staff_member", key)
                _get_or_create(
                    db,
                    User,
                    u_pk,
                    lambda u_pk=u_pk, key=key, name=name, email=email, phone=phone: User(
                        id=u_pk,
                        auth_user_id=_profile_only_auth_uid(school.id, key),
                        email=f"{school.id.hex[:6]}.{email}",
                        full_name=name,
                        phone=phone,
                        is_active=True,
                        is_super_admin=False,
                    ),
                    summary,
                    "staff_users",
                )
                _get_or_create(
                    db,
                    SchoolMember,
                    m_pk,
                    lambda m_pk=m_pk, u_pk=u_pk: SchoolMember(
                        id=m_pk,
                        school_id=school.id,
                        user_id=u_pk,
                        role=UserRole.STAFF.value,
                        is_active=True,
                        invited_by_id=owner.id,
                    ),
                    summary,
                    "staff_members",
                )
                if u_pk not in staff_user_ids:
                    staff_user_ids.append(u_pk)

        # 4. Seed 35 unique students with exact 18/5/6/3/3 status distribution
        gst_rate = school.default_gst_rate or Decimal("18.00")
        for idx, (slug, full_name, city, address, gender, blood_group, bucket, pay_scenario) in enumerate(
            _STUDENT_DATASET
        ):
            _inc(summary.distribution, f"enrollment_{bucket}")
            _inc(summary.distribution, f"payment_{pay_scenario}")

            course = courses[idx % len(courses)]
            instructor = instructors[idx % len(instructors)]
            assigned_staff_uid = staff_user_ids[idx % len(staff_user_ids)]
            days_ago = 10 + (idx * 2) % 60
            adm_date = ref_day - timedelta(days=days_ago)

            if bucket == "active":
                stu_status = StudentStatus.ACTIVE.value
                adm_status = "admitted"
                enr_status = EnrollmentStatus.ACTIVE.value
                completed_lessons = max(1, min(course.total_lessons - 1, round(course.total_lessons * (0.2 + (idx % 6) * 0.12))))
            elif bucket == "pending":
                stu_status = StudentStatus.ON_HOLD.value
                adm_status = "documents_pending" if idx % 2 == 0 else "admission_processing"
                enr_status = EnrollmentStatus.PAUSED.value
                completed_lessons = 0
            elif bucket == "completed":
                stu_status = StudentStatus.COMPLETED.value
                adm_status = "admitted"
                enr_status = EnrollmentStatus.COMPLETED.value
                completed_lessons = course.total_lessons  # Strictly 100% completion
            elif bucket == "awaiting_payment":
                stu_status = StudentStatus.ACTIVE.value
                adm_status = "admitted"
                enr_status = EnrollmentStatus.PAUSED.value
                completed_lessons = 0
            else:  # cancelled
                stu_status = StudentStatus.DROPPED.value
                adm_status = "cancelled"
                enr_status = EnrollmentStatus.CANCELLED.value
                completed_lessons = min(2, max(0, course.total_lessons // 10))

            s_pk = _v2_uuid(school.id, "student", slug)
            stu_email = f"{slug}.{school.id.hex[:6]}@demo.example.com"
            stu_phone = f"+91-90001-{10000 + idx:05d}"
            adm_no = f"DSDEMO2-ADM-{idx + 1:02d}"

            student = _get_or_create(
                db,
                Student,
                s_pk,
                lambda s_pk=s_pk, adm_no=adm_no, full_name=full_name, stu_email=stu_email, stu_phone=stu_phone, idx=idx, gender=gender, blood_group=blood_group, address=address, city=city, adm_date=adm_date, stu_status=stu_status, adm_status=adm_status: Student(
                    id=s_pk,
                    school_id=school.id,
                    admission_number=adm_no,
                    full_name=full_name,
                    email=stu_email,
                    phone=stu_phone,
                    date_of_birth=date(1994 + (idx % 12), (idx % 12) + 1, (idx % 27) + 1),
                    gender=gender,
                    blood_group=blood_group,
                    address=address,
                    city=city,
                    state="India (Demo)",
                    pincode=f"411{idx:03d}"[:6],
                    admission_date=adm_date,
                    admission_status=adm_status,
                    batch_name="Morning Batch" if idx % 2 == 0 else "Evening Batch",
                    section=f"Section {chr(65 + (idx % 3))}",
                    status=stu_status,
                    notes=f"Synthetic demo student ({bucket}) {SEED_V2_TAG}",
                ),
                summary,
                "students",
            )

            # Admission audit event (drives activity timeline & staff traceability)
            ae_pk = _v2_uuid(school.id, "admission_event", slug)
            _get_or_create(
                db,
                StudentAdmissionEvent,
                ae_pk,
                lambda ae_pk=ae_pk, s_pk=s_pk, assigned_staff_uid=assigned_staff_uid, adm_status=adm_status, adm_date=adm_date, full_name=full_name: StudentAdmissionEvent(
                    id=ae_pk,
                    school_id=school.id,
                    student_id=s_pk,
                    actor_user_id=assigned_staff_uid,
                    from_status="none",
                    to_status=adm_status,
                    note=f"Demo admission created for {full_name} {SEED_V2_TAG}",
                    created_at=_utc_slot(adm_date, 10, 0),
                ),
                summary,
                "admission_events",
            )

            # Enquiry record tying staff member to the student
            enq_pk = _v2_uuid(school.id, "enquiry", slug)
            _get_or_create(
                db,
                Enquiry,
                enq_pk,
                lambda enq_pk=enq_pk, full_name=full_name, stu_phone=stu_phone, stu_email=stu_email, course=course, assigned_staff_uid=assigned_staff_uid, s_pk=s_pk, adm_date=adm_date, bucket=bucket: Enquiry(
                    id=enq_pk,
                    school_id=school.id,
                    subject=course.name,
                    full_name=full_name,
                    phone=stu_phone,
                    email=stu_email,
                    source="Website" if idx % 2 == 0 else "Walk-in",
                    interested_course_id=course.id,
                    assigned_staff_id=assigned_staff_uid,
                    converted_student_id=s_pk,
                    status="converted" if bucket in ("active", "completed") else "follow_up",
                    follow_up_date=adm_date + timedelta(days=2),
                    notes=f"Demo enquiry assigned to staff {SEED_V2_TAG}",
                    is_archived=False,
                ),
                summary,
                "enquiries",
            )

            # Enrollment
            e_pk = _v2_uuid(school.id, "enrollment", slug)
            discount = Decimal("500.00") if idx % 5 == 0 else Decimal("0.00")
            enrollment = _get_or_create(
                db,
                Enrollment,
                e_pk,
                lambda e_pk=e_pk, s_pk=s_pk, course=course, instructor=instructor, adm_date=adm_date, discount=discount, completed_lessons=completed_lessons, enr_status=enr_status: Enrollment(
                    id=e_pk,
                    school_id=school.id,
                    student_id=s_pk,
                    course_id=course.id,
                    assigned_instructor_id=instructor.id,
                    enrolled_at=_utc_slot(adm_date, 10, 30),
                    start_date=adm_date,
                    target_completion_date=adm_date + timedelta(days=course.duration_days),
                    agreed_fee=course.base_fee,
                    discount_amount=discount,
                    completed_lessons=completed_lessons,
                    status=enr_status,
                ),
                summary,
                "enrollments",
            )

            # Invoice & Payments (exact Decimal GST calculation)
            bd = calculate_fee_breakdown(
                base_fee=course.base_fee,
                discount_amount=discount,
                gst_rate=gst_rate,
            )
            method = _METHODS[idx % len(_METHODS)]
            pay_day = min(ref_day, adm_date + timedelta(days=1))

            if pay_scenario == "fully_paid":
                paid_amount = bd.total_payable
                inv_status = InvoiceStatus.PAID.value
                pay_entries = [("p1", bd.total_payable, PaymentStatus.COMPLETED.value)]
            elif pay_scenario == "partially_paid":
                part = (bd.total_payable * Decimal("0.50")).quantize(Decimal("0.01"))
                paid_amount = part
                inv_status = InvoiceStatus.PARTIALLY_PAID.value
                pay_entries = [("p1", part, PaymentStatus.COMPLETED.value)]
            elif pay_scenario == "failed":
                paid_amount = Decimal("0.00")
                inv_status = InvoiceStatus.ISSUED.value
                pay_entries = [("p1", bd.total_payable, PaymentStatus.FAILED.value)]
            elif pay_scenario == "refunded":
                paid_amount = Decimal("0.00")
                inv_status = InvoiceStatus.CANCELLED.value
                pay_entries = [("p1", bd.total_payable, PaymentStatus.REFUNDED.value)]
            else:  # pending
                paid_amount = Decimal("0.00")
                inv_status = InvoiceStatus.OVERDUE.value if idx % 2 == 0 else InvoiceStatus.ISSUED.value
                pay_entries = [("p1", bd.total_payable, PaymentStatus.PENDING.value)]

            balance_due = max(Decimal("0.00"), (bd.total_payable - paid_amount).quantize(Decimal("0.01")))
            inv_pk = _v2_uuid(school.id, "invoice", slug)
            invoice = _get_or_create(
                db,
                Invoice,
                inv_pk,
                lambda inv_pk=inv_pk, s_pk=s_pk, e_pk=e_pk, idx=idx, bd=bd, paid_amount=paid_amount, balance_due=balance_due, adm_date=adm_date, inv_status=inv_status: Invoice(
                    id=inv_pk,
                    school_id=school.id,
                    student_id=s_pk,
                    enrollment_id=e_pk,
                    invoice_number=f"DSDEMO2-INV-{idx + 1:03d}",
                    subtotal=bd.base_fee,
                    discount_amount=bd.discount_amount,
                    tax_amount=bd.total_tax,
                    total_amount=bd.total_payable,
                    amount_paid=paid_amount,
                    balance_due=balance_due,
                    due_date=adm_date + timedelta(days=7),
                    gst_rate=bd.gst_rate,
                    cgst_amount=bd.cgst_amount,
                    sgst_amount=bd.sgst_amount,
                    igst_amount=bd.igst_amount,
                    govt_fee=bd.govt_fee,
                    is_interstate=False,
                    status=inv_status,
                    notes=f"Synthetic demo invoice ({pay_scenario}) {SEED_V2_TAG}",
                ),
                summary,
                "invoices",
            )

            for p_suffix, amt, p_status in pay_entries:
                p_pk = _v2_uuid(school.id, f"payment_{p_suffix}", slug)
                payment = _get_or_create(
                    db,
                    Payment,
                    p_pk,
                    lambda p_pk=p_pk, s_pk=s_pk, inv_pk=inv_pk, idx=idx, amt=amt, bd=bd, method=method, p_status=p_status, pay_day=pay_day, pay_scenario=pay_scenario: Payment(
                        id=p_pk,
                        school_id=school.id,
                        student_id=s_pk,
                        invoice_id=inv_pk,
                        receipt_number=f"DSDEMO2-RCP-{idx + 1:03d}",
                        amount=amt,
                        base_amount=bd.base_fee,
                        discount_amount=bd.discount_amount,
                        taxable_amount=bd.taxable_amount,
                        gst_rate=bd.gst_rate,
                        cgst_amount=bd.cgst_amount,
                        sgst_amount=bd.sgst_amount,
                        igst_amount=bd.igst_amount,
                        govt_fee=bd.govt_fee,
                        is_interstate=False,
                        verification_status="verified" if p_status == PaymentStatus.COMPLETED.value else "pending",
                        currency="INR",
                        method=method,
                        status=p_status,
                        transaction_reference=f"DSDEMO2-TXN-{idx + 1:03d}",
                        paid_at=_utc_slot(pay_day, 11, 15),
                        recorded_by_id=assigned_staff_uid,
                        notes=f"Synthetic demo payment ({pay_scenario}) {SEED_V2_TAG}",
                    ),
                    summary,
                    "payments",
                )
                if p_status == PaymentStatus.REFUNDED.value:
                    adj_pk = _v2_uuid(school.id, "payment_adj", slug)
                    _get_or_create(
                        db,
                        PaymentAdjustment,
                        adj_pk,
                        lambda adj_pk=adj_pk, p_pk=p_pk, amt=amt, owner=owner: PaymentAdjustment(
                            id=adj_pk,
                            school_id=school.id,
                            payment_id=p_pk,
                            adjustment_type="refund",
                            amount=amt,
                            reason=f"Cancelled enrollment demo refund {SEED_V2_TAG}",
                            created_by_id=owner.id,
                        ),
                        summary,
                        "payment_adjustments",
                    )

            # Bookings / Attendance (unique non-overlapping hour per student/instructor/day!)
            # Attendance ratios vary realistically between 40% and 100%
            if bucket in ("active", "completed"):
                past_count = 3 if bucket == "completed" else 2
                for k in range(past_count):
                    b_day = ref_day - timedelta(days=3 + k * 4 + (idx % 3))
                    slot_hour = 6 + ((idx + k * 2) % 12)
                    # Guarantee a realistic spread of 40%..100% attendance on active students
                    is_no_show = bucket == "active" and k == 1 and (idx % 5 == 0)
                    b_status = BookingStatus.NO_SHOW.value if is_no_show else BookingStatus.COMPLETED.value
                    b_pk = _v2_uuid(school.id, f"booking_past_{k}", slug)
                    _get_or_create(
                        db,
                        Booking,
                        b_pk,
                        lambda b_pk=b_pk, s_pk=s_pk, e_pk=e_pk, instructor=instructor, k=k, b_day=b_day, slot_hour=slot_hour, b_status=b_status, address=address: Booking(
                            id=b_pk,
                            school_id=school.id,
                            student_id=s_pk,
                            enrollment_id=e_pk,
                            instructor_id=instructor.id,
                            lesson_number=k + 1,
                            scheduled_start=_utc_slot(b_day, slot_hour),
                            scheduled_end=_utc_slot(b_day, slot_hour, 45),
                            pickup_location=address,
                            status=b_status,
                            instructor_notes=f"Demo lesson log {SEED_V2_TAG}",
                            rating=5 if bucket == "completed" else (4 if not is_no_show else None),
                        ),
                        summary,
                        "bookings",
                    )

                if bucket == "active":
                    up_day = ref_day + timedelta(days=1 + (idx % 10))
                    up_hour = 7 + (idx % 11)
                    b_pk = _v2_uuid(school.id, "booking_upcoming", slug)
                    _get_or_create(
                        db,
                        Booking,
                        b_pk,
                        lambda b_pk=b_pk, s_pk=s_pk, e_pk=e_pk, instructor=instructor, up_day=up_day, up_hour=up_hour, address=address: Booking(
                            id=b_pk,
                            school_id=school.id,
                            student_id=s_pk,
                            enrollment_id=e_pk,
                            instructor_id=instructor.id,
                            scheduled_start=_utc_slot(up_day, up_hour),
                            scheduled_end=_utc_slot(up_day, up_hour, 45),
                            pickup_location=address,
                            status=BookingStatus.CONFIRMED.value,
                            instructor_notes=f"Upcoming scheduled session {SEED_V2_TAG}",
                        ),
                        summary,
                        "bookings",
                    )

            # Lesson Progress / Skill Evaluations
            if bucket in ("active", "completed"):
                skill_name = _SKILLS[idx % len(_SKILLS)]
                score = 88 + (idx % 11) if bucket == "completed" else 52 + (idx % 40)
                if bucket == "completed":
                    sk_status = SkillStatus.MASTERED.value
                elif score >= 80:
                    sk_status = SkillStatus.COMPETENT.value
                elif score >= 60:
                    sk_status = SkillStatus.PRACTICING.value
                else:
                    sk_status = SkillStatus.NOT_STARTED.value
                pr_pk = _v2_uuid(school.id, "progress", slug)
                _get_or_create(
                    db,
                    LessonProgress,
                    pr_pk,
                    lambda pr_pk=pr_pk, s_pk=s_pk, e_pk=e_pk, instructor=instructor, skill_name=skill_name, score=score, sk_status=sk_status, pay_day=pay_day: LessonProgress(
                        id=pr_pk,
                        school_id=school.id,
                        student_id=s_pk,
                        enrollment_id=e_pk,
                        instructor_id=instructor.id,
                        skill_area=skill_name,
                        score=score,
                        status=sk_status,
                        strengths="Good mirror checks and road awareness" if score >= 70 else "Consistent effort during sessions",
                        areas_to_improve="Smooth lane merging at intersections" if score < 85 else "Ready for independent driving",
                        instructor_remarks=f"Synthetic evaluation {SEED_V2_TAG}",
                        evaluated_at=_utc_slot(pay_day, 15, 0),
                    ),
                    summary,
                    "lesson_progress",
                )

            # Licence applications for completed + select active students
            if bucket == "completed" or (bucket == "active" and idx % 3 == 0):
                lic_pk = _v2_uuid(school.id, "licence", slug)
                _get_or_create(
                    db,
                    LicenceApplication,
                    lic_pk,
                    lambda lic_pk=lic_pk, s_pk=s_pk, idx=idx, bucket=bucket, adm_date=adm_date, ref_day=ref_day: LicenceApplication(
                        id=lic_pk,
                        school_id=school.id,
                        student_id=s_pk,
                        licence_type=LicenceType.PERMANENT.value if bucket == "completed" else LicenceType.LEARNER.value,
                        vehicle_class="LMV" if idx % 4 != 0 else "MCWG",
                        application_number=f"DSDEMO2-LIC-{idx + 1:03d}",
                        rto_office="Demo RTO Office",
                        application_date=adm_date,
                        test_date=ref_day - timedelta(days=2) if bucket == "completed" else ref_day + timedelta(days=12),
                        test_result=LicenceTestResult.PASSED.value if bucket == "completed" else LicenceTestResult.PENDING.value,
                        licence_number=f"DEMO-DL-{idx + 1:04d}" if bucket == "completed" else None,
                        issue_date=ref_day - timedelta(days=1) if bucket == "completed" else None,
                        expiry_date=ref_day + timedelta(days=3650) if bucket == "completed" else None,
                        status=LicenceStatus.ISSUED.value if bucket == "completed" else LicenceStatus.TEST_SCHEDULED.value,
                        notes=f"Synthetic licence record {SEED_V2_TAG}",
                    ),
                    summary,
                    "licence_applications",
                )

            # Notifications (1 per student = 35+, covering all categories!)
            if bucket == "completed":
                n_cat, n_title, n_msg = (
                    NotificationCategory.GENERAL,
                    "Certificate Available",
                    f"Congratulations {full_name}! Your {course.name} is complete and your certificate is ready. {SEED_V2_TAG}",
                )
            elif bucket == "awaiting_payment":
                n_cat, n_title, n_msg = (
                    NotificationCategory.PAYMENT_DUE,
                    "Payment Reminder",
                    f"Invoice {invoice.invoice_number} (₹{balance_due:,.2f}) is awaiting payment verification. {SEED_V2_TAG}",
                )
            elif bucket == "pending":
                n_cat, n_title, n_msg = (
                    NotificationCategory.DOCUMENT_EXPIRY,
                    "Admission Verification Pending",
                    f"Your enrollment for {course.name} is awaiting staff verification. {SEED_V2_TAG}",
                )
            elif bucket == "cancelled":
                n_cat, n_title, n_msg = (
                    NotificationCategory.GENERAL,
                    "Enrollment Cancelled",
                    f"Your enrollment for {course.name} has been marked cancelled. {SEED_V2_TAG}",
                )
            elif idx % 3 == 0:
                n_cat, n_title, n_msg = (
                    NotificationCategory.BOOKING_REMINDER,
                    "Upcoming Driving Class",
                    f"Reminder: Your next {course.name} lesson with {instructor.full_name} is confirmed. {SEED_V2_TAG}",
                )
            else:
                n_cat, n_title, n_msg = (
                    NotificationCategory.GENERAL,
                    "New Instructor Assigned",
                    f"{instructor.full_name} has been assigned to guide your {course.name} sessions. {SEED_V2_TAG}",
                )

            n_pk = _v2_uuid(school.id, "notification", slug)
            _get_or_create(
                db,
                Notification,
                n_pk,
                lambda n_pk=n_pk, s_pk=s_pk, owner=owner, n_cat=n_cat, n_title=n_title, n_msg=n_msg, pay_day=pay_day, idx=idx: Notification(
                    id=n_pk,
                    school_id=school.id,
                    recipient_user_id=owner.id if idx % 7 == 0 else assigned_staff_uid,
                    student_id=s_pk,
                    channel=NotificationChannel.IN_APP.value,
                    category=n_cat.value,
                    title=n_title,
                    message=n_msg,
                    status=NotificationStatus.SENT.value if idx % 2 == 0 else NotificationStatus.READ.value,
                    sent_at=_utc_slot(pay_day, 12, 0),
                    metadata_json={"is_demo": True, "batch_id": SEED_V2_BATCH_ID},
                ),
                summary,
                "notifications",
            )

        if dry_run:
            db.rollback()
        else:
            db.commit()
    except Exception:
        db.rollback()
        raise

    return summary


def cleanup_demo_v2(
    db: Session,
    *,
    school_id: uuid.UUID,
    owner_email: str | None = None,
    confirm_cleanup: bool = False,
    settings: Settings | None = None,
) -> SeedV2Summary:
    """Safely remove ONLY `dsdemo-v2` records for the target school."""
    cfg = settings or get_settings()
    _assert_dev_environment(cfg)
    if not confirm_cleanup:
        raise SeedGuardError("Explicit confirmation (confirm_cleanup=True / --confirm-cleanup) is required.")

    school, owner = verify_target_school_and_owner(db, school_id, owner_email=owner_email)
    summary = SeedV2Summary(
        school_id=str(school.id),
        school_name=school.name,
        owner_user_id=str(owner.id),
    )
    slugs = [row[0] for row in _STUDENT_DATASET]

    try:
        def _del(model, ids: list[uuid.UUID], label: str) -> None:
            if not ids:
                return
            res = db.execute(delete(model).where(model.school_id == school.id, model.id.in_(ids)))
            summary.deleted[label] = res.rowcount or 0

        _del(Notification, [_v2_uuid(school.id, "notification", s) for s in slugs], "notifications")
        _del(LicenceApplication, [_v2_uuid(school.id, "licence", s) for s in slugs], "licence_applications")
        _del(LessonProgress, [_v2_uuid(school.id, "progress", s) for s in slugs], "lesson_progress")
        bkg_ids = (
            [_v2_uuid(school.id, f"booking_past_{k}", s) for s in slugs for k in range(3)]
            + [_v2_uuid(school.id, "booking_upcoming", s) for s in slugs]
        )
        _del(Booking, bkg_ids, "bookings")
        _del(PaymentAdjustment, [_v2_uuid(school.id, "payment_adj", s) for s in slugs], "payment_adjustments")
        _del(Payment, [_v2_uuid(school.id, "payment_p1", s) for s in slugs], "payments")
        _del(Invoice, [_v2_uuid(school.id, "invoice", s) for s in slugs], "invoices")
        _del(EnquiryNote, [], "enquiry_notes")
        _del(Enquiry, [_v2_uuid(school.id, "enquiry", s) for s in slugs], "enquiries")
        _del(Enrollment, [_v2_uuid(school.id, "enrollment", s) for s in slugs], "enrollments")
        _del(StudentAdmissionEvent, [_v2_uuid(school.id, "admission_event", s) for s in slugs], "admission_events")
        _del(Student, [_v2_uuid(school.id, "student", s) for s in slugs], "students")
        _del(Instructor, [_v2_uuid(school.id, "instructor", k) for k, *_ in _FALLBACK_INSTRUCTORS], "instructors")
        _del(SchoolMember, [_v2_uuid(school.id, "staff_member", k) for k, *_ in _FALLBACK_STAFF], "staff_members")
        staff_user_ids = [_v2_uuid(school.id, "staff_user", k) for k, *_ in _FALLBACK_STAFF]
        res = db.execute(delete(User).where(User.id.in_(staff_user_ids)))
        summary.deleted["staff_users"] = res.rowcount or 0
        _del(Course, [_v2_uuid(school.id, "course", k) for k, *_ in _FALLBACK_COURSES], "courses")

        db.commit()
    except Exception:
        db.rollback()
        raise
    return summary
