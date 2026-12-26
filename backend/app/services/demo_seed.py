"""Development-only, idempotent synthetic demo dataset service for DriveSaarthi.

Security & Safety Guarantees:
  - Refuses to execute when ENVIRONMENT == 'production'.
  - Never creates a school automatically; requires an existing active school_id
    with an active `school_owner` membership.
  - Uses deterministic UUIDv5 keys scoped strictly to `(school_id, SEED_BATCH_ID)`
    so repeated runs are idempotent (0 duplicates) and never collide across schools.
  - Cleanup removes ONLY records belonging to this exact seed batch for the target
    school — real users, real schools, real memberships, and real business records
    are never touched.
  - Uses fictional Indian names, `@example.com` emails, fictional `+91-90000-*`
    phone numbers, and authoritative Decimal GST calculation (`calculate_fee_breakdown`).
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
    PaymentMethod,
    PaymentStatus,
    SkillStatus,
    StudentStatus,
    TransmissionType,
    UserRole,
    VehicleCategory,
    VehicleStatus,
)
from app.models.booking import Booking
from app.models.course import Course
from app.models.enquiry import Enquiry, EnquiryNote
from app.models.expense import Expense
from app.models.instructor import Instructor
from app.models.licence import LicenceApplication
from app.models.maintenance import MaintenanceRecord
from app.models.payment import Invoice, Payment
from app.models.progress import LessonProgress
from app.models.school import School, SchoolMember
from app.models.student import Enrollment, Student
from app.models.user import User
from app.models.vehicle import Vehicle
from app.services.financials import calculate_fee_breakdown

SEED_BATCH_ID = "dsdemo-v1"
SEED_TAG = "[DSDEMO:v1]"
_NAMESPACE = uuid.UUID("6ba7b810-9dad-11d1-80b4-00c04fd430c8")
# Matches schools.py `_PROFILE_ONLY_PREFIX` so staff records cleanly show has_login_account=False.
_PROFILE_ONLY_PREFIX = "00000000-0000-4000-8000-"


class SeedGuardError(RuntimeError):
    """Raised when safety guards prevent demo seed/cleanup execution."""


@dataclass(slots=True)
class SeedSummary:
    school_id: str
    school_name: str
    owner_user_id: str
    batch_id: str = SEED_BATCH_ID
    created: dict[str, int] = field(default_factory=dict)
    skipped_existing: dict[str, int] = field(default_factory=dict)
    deleted: dict[str, int] = field(default_factory=dict)
    dry_run: bool = False


def _seed_uuid(school_id: uuid.UUID, kind: str, key: str) -> uuid.UUID:
    return uuid.uuid5(_NAMESPACE, f"{SEED_BATCH_ID}:{school_id}:{kind}:{key}")


def _profile_only_auth_uid(school_id: uuid.UUID, key: str) -> uuid.UUID:
    digest = hashlib.sha256(f"{SEED_BATCH_ID}:{school_id}:staff-auth:{key}".encode("utf-8")).hexdigest()[:12]
    return uuid.UUID(f"{_PROFILE_ONLY_PREFIX}{digest}")


def _utc_slot(target_day: date, ist_hour: int, ist_minute: int = 0) -> datetime:
    """Convert an IST wall-clock slot (06:00–19:30) to UTC timezone-aware datetime."""
    ist = timezone(timedelta(hours=5, minutes=30))
    return datetime.combine(target_day, time(ist_hour, ist_minute), tzinfo=ist).astimezone(timezone.utc)


def _assert_dev_environment(cfg: Settings) -> None:
    if cfg.ENVIRONMENT == "production":
        raise SeedGuardError(
            "Refusing to run demo seed/cleanup in ENVIRONMENT='production'."
        )


def verify_target_school_and_owner(
    db: Session,
    school_id: uuid.UUID,
    *,
    owner_email: str | None = None,
) -> tuple[School, User]:
    """Ensure target school exists, is active, and has an active school_owner membership."""
    school = db.get(School, school_id)
    if school is None or not school.is_active:
        raise SeedGuardError(
            f"Target school {school_id} does not exist or is inactive. Complete school setup first."
        )

    stmt = (
        select(User)
        .join(SchoolMember, SchoolMember.user_id == User.id)
        .where(
            SchoolMember.school_id == school_id,
            SchoolMember.role == UserRole.SCHOOL_OWNER.value,
            SchoolMember.is_active.is_(True),
            User.is_active.is_(True),
        )
    )
    if owner_email:
        stmt = stmt.where(User.email == owner_email.strip().lower())

    owner = db.execute(stmt.order_by(SchoolMember.joined_at)).scalars().first()
    if owner is None:
        detail = f" matching {owner_email}" if owner_email else ""
        raise SeedGuardError(
            f"No active school_owner membership found for school {school_id}{detail}. "
            "Register/verify the owner membership before running demo seed."
        )
    return school, owner


def _inc(bucket: dict[str, int], key: str, delta: int = 1) -> None:
    bucket[key] = bucket.get(key, 0) + delta


def _get_or_create(
    db: Session,
    model_cls,
    pk: uuid.UUID,
    factory,
    summary: SeedSummary,
    bucket_name: str,
):
    existing = db.get(model_cls, pk)
    if existing is not None:
        _inc(summary.skipped_existing, bucket_name)
        return existing
    obj = factory()
    if not summary.dry_run:
        db.add(obj)
        db.flush()
    _inc(summary.created, bucket_name)
    return obj


def _month_shift(d: date, months_back: int) -> date:
    """Safely shift a date backward by N months, clamping day to 28."""
    year = d.year
    month = d.month - months_back
    while month <= 0:
        month += 12
        year -= 1
    return date(year, month, min(d.day, 28))


def _seed_key_maps() -> tuple[list[str], list[str], list[str], list[str], list[str], list[str]]:
    courses = ["scooty", "car_manual", "car_auto", "car_licence", "refresher", "commercial"]
    instructors = ["vikram", "anjali", "ramesh", "meera", "sandeep", "deepak"]
    staff = ["sunita", "manoj", "kavita", "amit", "pooja"]
    vehicles = ["v1", "v2", "v3", "v4", "v5", "v6"]
    students = ["aarav", "priya", "rahul", "ananya", "rohan", "neha"]
    enquiries = ["e1", "e2", "e3", "e4", "e5", "e6"]
    return courses, instructors, staff, vehicles, students, enquiries


def seed_demo_data(
    db: Session,
    *,
    school_id: uuid.UUID,
    owner_email: str | None = None,
    dry_run: bool = False,
    today: date | None = None,
    settings: Settings | None = None,
) -> SeedSummary:
    """Populate realistic, interlinked synthetic demo records for ONE active dev school."""
    cfg = settings or get_settings()
    _assert_dev_environment(cfg)

    school, owner = verify_target_school_and_owner(db, school_id, owner_email=owner_email)
    ref_day = today or date.today()
    summary = SeedSummary(
        school_id=str(school.id),
        school_name=school.name,
        owner_user_id=str(owner.id),
        dry_run=dry_run,
    )

    try:
        # 1. Courses (6)
        course_specs = [
            ("scooty", "Two-Wheeler Scooter Foundation", "DSDEMO-CRS-01", VehicleCategory.TWO_WHEELER.value, 15, 10, 45, Decimal("3500.00"), True, True, "10 practical scooter sessions + road signs theory class."),
            ("car_manual", "Car Learner (Manual)", "DSDEMO-CRS-02", VehicleCategory.FOUR_WHEELER.value, 30, 20, 45, Decimal("7500.00"), False, True, "20 dual-control manual car lessons, clutch balance, city traffic & parking."),
            ("car_auto", "Car Learner (Automatic)", "DSDEMO-CRS-03", VehicleCategory.FOUR_WHEELER.value, 25, 18, 45, Decimal("9000.00"), True, True, "18 automatic car sessions ideal for city commuters with RTO theory prep."),
            ("car_licence", "Car + Licence Complete Combo", "DSDEMO-CRS-04", VehicleCategory.FOUR_WHEELER.value, 35, 22, 60, Decimal("10500.00"), True, True, "22 car lessons + LL/DL application assistance + mock RTO driving test."),
            ("refresher", "Highway & City Refresher", "DSDEMO-CRS-05", VehicleCategory.REFRESHER.value, 10, 6, 60, Decimal("2800.00"), False, True, "Confidence booster for licensed drivers covering highways and hill starts."),
            ("commercial", "Commercial LMV Readiness", "DSDEMO-CRS-06", VehicleCategory.COMMERCIAL.value, 45, 25, 60, Decimal("12000.00"), True, False, "Paused batch — advanced commercial LMV handling and defensive driving."),
        ]
        course_map: dict[str, Course] = {}
        for key, name, code, cat, days, lessons, mins, fee, lic, active, desc in course_specs:
            pk = _seed_uuid(school.id, "course", key)
            course_map[key] = _get_or_create(
                db,
                Course,
                pk,
                lambda pk=pk, name=name, code=code, cat=cat, days=days, lessons=lessons, mins=mins, fee=fee, lic=lic, active=active, desc=desc: Course(
                    id=pk,
                    school_id=school.id,
                    name=name,
                    code=code,
                    description=f"{desc} {SEED_TAG}",
                    vehicle_category=cat,
                    duration_days=days,
                    total_lessons=lessons,
                    lesson_duration_minutes=mins,
                    base_fee=fee,
                    includes_licence_assistance=lic,
                    syllabus=[
                        {"module": 1, "topic": "Controls & Road Safety Theory"},
                        {"module": 2, "topic": "City Traffic & Lane Discipline"},
                        {"module": 3, "topic": "Parking & RTO Test Maneuvers"},
                    ],
                    is_active=active,
                ),
                summary,
                "courses",
            )

        # 2. Instructors (6)
        instructor_specs = [
            ("vikram", "DSDEMO-EMP-01", "Vikram Deshpande", "vikram.deshpande@example.com", "+91-90000-01001", "MH12-2016-0041122", ref_day + timedelta(days=520), ["Car Learner (Manual)", "Car + Licence Complete Combo"], Decimal("420.00"), 8, "06:00", "14:00", True),
            ("anjali", "DSDEMO-EMP-02", "Anjali Kulkarni", "anjali.kulkarni@example.com", "+91-90000-01002", "MH12-2018-0058831", ref_day + timedelta(days=18), ["Two-Wheeler Scooter Foundation", "Car Learner (Automatic)"], Decimal("450.00"), 8, "07:00", "15:00", True),
            ("ramesh", "DSDEMO-EMP-03", "Ramesh Nair", "ramesh.nair@example.com", "+91-90000-01003", "MH12-2015-0029304", ref_day + timedelta(days=740), ["Highway & City Refresher", "Car Learner (Manual)"], Decimal("480.00"), 7, "11:00", "19:00", True),
            ("meera", "DSDEMO-EMP-04", "Meera Iyer", "meera.iyer@example.com", "+91-90000-01004", "MH12-2019-0067410", ref_day + timedelta(days=390), ["Car Learner (Automatic)", "Car + Licence Complete Combo"], Decimal("430.00"), 8, "08:00", "16:00", True),
            ("sandeep", "DSDEMO-EMP-05", "Sandeep Yadav", "sandeep.yadav@example.com", "+91-90000-01005", "MH12-2017-0038192", ref_day + timedelta(days=260), ["Two-Wheeler Scooter Foundation", "Highway & City Refresher"], Decimal("380.00"), 9, "12:00", "20:00", True),
            ("deepak", "DSDEMO-EMP-06", "Deepak Pawar", "deepak.pawar@example.com", "+91-90000-01006", "MH12-2014-0019283", ref_day + timedelta(days=150), ["Commercial LMV Readiness"], Decimal("400.00"), 6, "06:00", "14:00", False),
        ]
        inst_map: dict[str, Instructor] = {}
        for key, code, name, email, phone, lic, expiry, specs, rate, max_l, s_time, e_time, active in instructor_specs:
            pk = _seed_uuid(school.id, "instructor", key)
            inst_map[key] = _get_or_create(
                db,
                Instructor,
                pk,
                lambda pk=pk, code=code, name=name, email=email, phone=phone, lic=lic, expiry=expiry, specs=specs, rate=rate, max_l=max_l, s_time=s_time, e_time=e_time, active=active: Instructor(
                    id=pk,
                    school_id=school.id,
                    employee_code=code,
                    full_name=name,
                    email=email,
                    phone=phone,
                    licence_number=lic,
                    licence_expiry=expiry,
                    specializations=specs,
                    hourly_rate=rate,
                    max_daily_lessons=max_l,
                    working_hours={
                        "shift_start": s_time,
                        "shift_end": e_time,
                        "days": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
                        "seed_tag": SEED_TAG,
                    },
                    is_active=active,
                ),
                summary,
                "instructors",
            )

        # 3. Staff (5 profile-only users + school_members with role="staff")
        staff_specs = [
            ("sunita", "Sunita Joshi", "sunita.joshi.demo@example.com", "+91-90000-02001", True),
            ("manoj", "Manoj Tiwari", "manoj.tiwari.demo@example.com", "+91-90000-02002", True),
            ("kavita", "Kavita Menon", "kavita.menon.demo@example.com", "+91-90000-02003", True),
            ("amit", "Amit Verma", "amit.verma.demo@example.com", "+91-90000-02004", True),
            ("pooja", "Pooja Bhat", "pooja.bhat.demo@example.com", "+91-90000-02005", False),
        ]
        staff_users: dict[str, User] = {}
        for key, name, email, phone, active in staff_specs:
            user_pk = _seed_uuid(school.id, "staff_user", key)
            member_pk = _seed_uuid(school.id, "staff_member", key)
            # Short school-scoped email guarantees zero collision across different dev schools.
            scoped_email = f"{school.id.hex[:6]}.{email}"
            user = _get_or_create(
                db,
                User,
                user_pk,
                lambda user_pk=user_pk, key=key, name=name, scoped_email=scoped_email, phone=phone, active=active: User(
                    id=user_pk,
                    auth_user_id=_profile_only_auth_uid(school.id, key),
                    email=scoped_email,
                    full_name=name,
                    phone=phone,
                    is_active=active,
                    is_super_admin=False,
                ),
                summary,
                "staff_users",
            )
            staff_users[key] = user
            _get_or_create(
                db,
                SchoolMember,
                member_pk,
                lambda member_pk=member_pk, user_pk=user_pk, active=active: SchoolMember(
                    id=member_pk,
                    school_id=school.id,
                    user_id=user_pk,
                    role=UserRole.STAFF.value,
                    is_active=active,
                    invited_by_id=owner.id,
                ),
                summary,
                "staff_members",
            )

        # 4. Vehicles (6)
        vehicle_specs = [
            ("v1", "MH12DS0001", "Maruti Suzuki", "Swift", 2023, VehicleCategory.FOUR_WHEELER.value, TransmissionType.MANUAL.value, "Petrol", True, "White", ref_day + timedelta(days=210), ref_day + timedelta(days=95), 24500, 30000, VehicleStatus.ACTIVE.value, "Assigned primarily to Vikram Deshpande"),
            ("v2", "MH12DS0002", "Hyundai", "Grand i10 Nios", 2024, VehicleCategory.FOUR_WHEELER.value, TransmissionType.AUTOMATIC.value, "Petrol", True, "Silver", ref_day + timedelta(days=19), ref_day + timedelta(days=120), 14200, 20000, VehicleStatus.ACTIVE.value, "Assigned primarily to Meera Iyer — insurance renewal soon"),
            ("v3", "MH12DS0003", "Honda", "Activa 6G", 2023, VehicleCategory.TWO_WHEELER.value, TransmissionType.AUTOMATIC.value, "Petrol", False, "Blue", ref_day + timedelta(days=180), ref_day + timedelta(days=22), 8900, 12000, VehicleStatus.ACTIVE.value, "Assigned primarily to Anjali Kulkarni"),
            ("v4", "MH12DS0004", "Tata", "Tiago EV", 2024, VehicleCategory.FOUR_WHEELER.value, TransmissionType.ELECTRIC.value, "Electric", True, "Teal", ref_day + timedelta(days=320), ref_day + timedelta(days=320), 9600, 15000, VehicleStatus.ACTIVE.value, "Assigned primarily to Ramesh Nair"),
            ("v5", "MH12DS0005", "Maruti Suzuki", "WagonR", 2022, VehicleCategory.FOUR_WHEELER.value, TransmissionType.MANUAL.value, "CNG", True, "Grey", ref_day + timedelta(days=90), ref_day + timedelta(days=60), 41200, 42000, VehicleStatus.MAINTENANCE.value, "In workshop for clutch plate replacement"),
            ("v6", "MH12DS0006", "TVS", "Jupiter", 2021, VehicleCategory.TWO_WHEELER.value, TransmissionType.AUTOMATIC.value, "Petrol", False, "Red", ref_day + timedelta(days=45), ref_day + timedelta(days=40), 19800, 20000, VehicleStatus.INACTIVE.value, "Standby scooter — assigned to Sandeep Yadav when active"),
        ]
        veh_map: dict[str, Vehicle] = {}
        for key, reg, make, model, yr, vtype, trans, fuel, dual, color, ins_exp, puc_exp, odo, next_svc, status, note in vehicle_specs:
            pk = _seed_uuid(school.id, "vehicle", key)
            veh_map[key] = _get_or_create(
                db,
                Vehicle,
                pk,
                lambda pk=pk, reg=reg, make=make, model=model, yr=yr, vtype=vtype, trans=trans, fuel=fuel, dual=dual, color=color, ins_exp=ins_exp, puc_exp=puc_exp, odo=odo, next_svc=next_svc, status=status, note=note: Vehicle(
                    id=pk,
                    school_id=school.id,
                    registration_number=reg,
                    make=make,
                    model=model,
                    year=yr,
                    vehicle_type=vtype,
                    transmission=trans,
                    fuel_type=fuel,
                    dual_control=dual,
                    color=color,
                    insurance_number=f"INS-{reg}",
                    insurance_expiry=ins_exp,
                    puc_expiry=puc_exp,
                    fitness_expiry=ref_day + timedelta(days=400),
                    last_service_date=ref_day - timedelta(days=65),
                    odometer_km=odo,
                    next_service_due_km=next_svc,
                    status=status,
                    notes=f"{note} {SEED_TAG}",
                ),
                summary,
                "vehicles",
            )

        # 5. Students (6) + Enrollments (6)
        student_specs = [
            ("aarav", "DSDEMO-ADM-01", "Aarav Sharma", "aarav.sharma@example.com", "+91-90000-00101", date(2002, 5, 14), "male", "O+", "14 Park Street, Kothrud", StudentStatus.ACTIVE.value, ref_day - timedelta(days=42), "car_licence", "vikram", 10, Decimal("0.00"), EnrollmentStatus.ACTIVE.value),
            ("priya", "DSDEMO-ADM-02", "Priya Verma", "priya.verma@example.com", "+91-90000-00102", date(1999, 11, 22), "female", "A+", "22 Residency Lane, Baner", StudentStatus.ACTIVE.value, ref_day - timedelta(days=28), "car_auto", "meera", 8, Decimal("500.00"), EnrollmentStatus.ACTIVE.value),
            ("rahul", "DSDEMO-ADM-03", "Rahul Singh", "rahul.singh@example.com", "+91-90000-00103", date(1997, 3, 9), "male", "B+", "8 Station Road, Camp", StudentStatus.COMPLETED.value, ref_day - timedelta(days=75), "car_manual", "vikram", 20, Decimal("0.00"), EnrollmentStatus.COMPLETED.value),
            ("ananya", "DSDEMO-ADM-04", "Ananya Gupta", "ananya.gupta@example.com", "+91-90000-00104", date(2004, 8, 3), "female", "AB+", "5 Lakeview Enclave, Aundh", StudentStatus.ACTIVE.value, ref_day - timedelta(days=19), "scooty", "anjali", 6, Decimal("0.00"), EnrollmentStatus.ACTIVE.value),
            ("rohan", "DSDEMO-ADM-05", "Rohan Mishra", "rohan.mishra@example.com", "+91-90000-00105", date(1995, 1, 27), "male", "O-", "31 Hill Top Colony, Hadapsar", StudentStatus.ON_HOLD.value, ref_day - timedelta(days=54), "refresher", "ramesh", 2, Decimal("300.00"), EnrollmentStatus.PAUSED.value),
            ("neha", "DSDEMO-ADM-06", "Neha Patel", "neha.patel@example.com", "+91-90000-00106", date(2001, 12, 16), "female", "B-", "19 Green Meadow, Wakad", StudentStatus.ACTIVE.value, ref_day - timedelta(days=12), "car_manual", "ramesh", 4, Decimal("0.00"), EnrollmentStatus.ACTIVE.value),
        ]
        stu_map: dict[str, Student] = {}
        enr_map: dict[str, Enrollment] = {}
        for key, adm, name, email, phone, dob, gender, blood, addr, st_status, adm_date, c_key, i_key, done_l, disc, enr_status in student_specs:
            s_pk = _seed_uuid(school.id, "student", key)
            stu_map[key] = _get_or_create(
                db,
                Student,
                s_pk,
                lambda s_pk=s_pk, adm=adm, name=name, email=email, phone=phone, dob=dob, gender=gender, blood=blood, addr=addr, st_status=st_status, adm_date=adm_date: Student(
                    id=s_pk,
                    school_id=school.id,
                    admission_number=adm,
                    full_name=name,
                    email=email,
                    phone=phone,
                    date_of_birth=dob,
                    gender=gender,
                    blood_group=blood,
                    address=addr,
                    city=school.city or "Pune",
                    state="Maharashtra",
                    pincode="411001",
                    admission_date=adm_date,
                    status=st_status,
                    notes=f"Synthetic demo student {SEED_TAG}",
                ),
                summary,
                "students",
            )
            e_pk = _seed_uuid(school.id, "enrollment", key)
            course = course_map[c_key]
            inst = inst_map[i_key]
            enr_map[key] = _get_or_create(
                db,
                Enrollment,
                e_pk,
                lambda e_pk=e_pk, s_pk=s_pk, course=course, inst=inst, adm_date=adm_date, done_l=done_l, disc=disc, enr_status=enr_status: Enrollment(
                    id=e_pk,
                    school_id=school.id,
                    student_id=s_pk,
                    course_id=course.id,
                    assigned_instructor_id=inst.id,
                    start_date=adm_date,
                    target_completion_date=adm_date + timedelta(days=course.duration_days),
                    agreed_fee=course.base_fee,
                    discount_amount=disc,
                    completed_lessons=done_l,
                    status=enr_status,
                ),
                summary,
                "enrollments",
            )

        # 6. Enquiries (6) + Enquiry Notes (6)
        enquiry_specs = [
            ("e1", "Siddharth Jain", "+91-90000-03001", "siddharth.jain@example.com", "Walk-in", "car_manual", "07:00–08:00", "new", ref_day + timedelta(days=1), "sunita", None, "Visited desk asking for morning manual batch."),
            ("e2", "Divya Kulkarni", "+91-90000-03002", "divya.kulkarni@example.com", "Website", "car_auto", "09:00–10:00", "contacted", ref_day + timedelta(days=2), "manoj", None, "Shared fee brochure over email; prefers female instructor."),
            ("e3", "Karan Malhotra", "+91-90000-03003", "karan.malhotra@example.com", "Instagram", "car_licence", "17:00–18:00", "follow_up", ref_day, "kavita", None, "Interested in Car + Licence combo, requested weekend trial."),
            ("e4", "Aarav Sharma", "+91-90000-00101", "aarav.sharma@example.com", "Google Maps", "car_licence", "08:00–09:00", "converted", ref_day - timedelta(days=43), "sunita", "aarav", "Converted after trial session and enrolled in Car + Licence."),
            ("e5", "Tanvi Deshmukh", "+91-90000-03005", "tanvi.deshmukh@example.com", "Referral", "scooty", "16:00–17:00", "follow_up", ref_day + timedelta(days=3), "amit", None, "Referred by Ananya Gupta; finalizing college schedule."),
            ("e6", "Harshvardhan Rao", "+91-90000-03006", "harsh.rao@example.com", "Phone Call", "refresher", "18:00–19:00", "lost", None, "manoj", None, "Relocated to another city before enrollment."),
        ]
        for key, name, phone, email, src, c_key, p_time, status, f_date, stf_key, conv_stu_key, note_txt in enquiry_specs:
            pk = _seed_uuid(school.id, "enquiry", key)
            enq = _get_or_create(
                db,
                Enquiry,
                pk,
                lambda pk=pk, name=name, phone=phone, email=email, src=src, c_key=c_key, p_time=p_time, status=status, f_date=f_date, stf_key=stf_key, conv_stu_key=conv_stu_key, note_txt=note_txt: Enquiry(
                    id=pk,
                    school_id=school.id,
                    full_name=name,
                    phone=phone,
                    email=email,
                    source=src,
                    interested_course_id=course_map[c_key].id,
                    preferred_time=p_time,
                    status=status,
                    follow_up_date=f_date,
                    assigned_staff_id=staff_users[stf_key].id,
                    converted_student_id=stu_map[conv_stu_key].id if conv_stu_key else None,
                    notes=f"{note_txt} {SEED_TAG}",
                    is_archived=False,
                ),
                summary,
                "enquiries",
            )
            n_pk = _seed_uuid(school.id, "enquiry_note", key)
            _get_or_create(
                db,
                EnquiryNote,
                n_pk,
                lambda n_pk=n_pk, enq=enq, stf_key=stf_key, note_txt=note_txt, f_date=f_date: EnquiryNote(
                    id=n_pk,
                    school_id=school.id,
                    enquiry_id=enq.id,
                    author_user_id=staff_users[stf_key].id,
                    note=f"{note_txt} {SEED_TAG}",
                    follow_up_date=f_date,
                ),
                summary,
                "enquiry_notes",
            )

        # 7. Bookings / Lessons (8 — past completed, today active, future scheduled, 1 cancelled; zero overlaps!)
        booking_specs = [
            ("b1", "rahul", "vikram", "v1", 19, ref_day - timedelta(days=6), 8, 9, BookingStatus.COMPLETED.value, "Reverse & parallel parking mastered.", 5),
            ("b2", "rahul", "vikram", "v1", 20, ref_day - timedelta(days=3), 8, 9, BookingStatus.COMPLETED.value, "Final mock RTO drive cleared smoothly.", 5),
            ("b3", "aarav", "vikram", "v1", 9, ref_day - timedelta(days=2), 10, 11, BookingStatus.COMPLETED.value, "Improved clutch bite control on inclines.", 4),
            ("b4", "priya", "meera", "v2", 7, ref_day - timedelta(days=1), 9, 10, BookingStatus.COMPLETED.value, "Confident steering and lane merges.", 4),
            ("b5", "aarav", "vikram", "v1", 10, ref_day, 9, 10, BookingStatus.CONFIRMED.value, "City intersection & signal discipline.", None),
            ("b6", "ananya", "anjali", "v3", 7, ref_day, 11, 12, BookingStatus.SCHEDULED.value, "Figure-8 balance track practice.", None),
            ("b7", "neha", "ramesh", "v4", 5, ref_day + timedelta(days=1), 15, 16, BookingStatus.SCHEDULED.value, "Gear shifting and mirror checks.", None),
            ("b8", "rohan", "ramesh", "v4", 3, ref_day - timedelta(days=4), 17, 18, BookingStatus.CANCELLED.value, "Cancelled by student due to travel.", None),
        ]
        bkg_map: dict[str, Booking] = {}
        for key, s_key, i_key, v_key, l_no, day_val, h_start, h_end, status, notes, rating in booking_specs:
            pk = _seed_uuid(school.id, "booking", key)
            bkg_map[key] = _get_or_create(
                db,
                Booking,
                pk,
                lambda pk=pk, s_key=s_key, i_key=i_key, v_key=v_key, l_no=l_no, day_val=day_val, h_start=h_start, h_end=h_end, status=status, notes=notes, rating=rating: Booking(
                    id=pk,
                    school_id=school.id,
                    student_id=stu_map[s_key].id,
                    enrollment_id=enr_map[s_key].id,
                    instructor_id=inst_map[i_key].id,
                    vehicle_id=veh_map[v_key].id,
                    lesson_number=l_no,
                    scheduled_start=_utc_slot(day_val, h_start),
                    scheduled_end=_utc_slot(day_val, h_end),
                    pickup_location=stu_map[s_key].address,
                    status=status,
                    cancellation_reason="Student travel schedule" if status == BookingStatus.CANCELLED.value else None,
                    instructor_notes=f"{notes} {SEED_TAG}",
                    rating=rating,
                ),
                summary,
                "bookings",
            )

        # 8. Attendance / Lesson Progress (8 linked to valid students, enrollments, bookings & instructors)
        progress_specs = [
            ("p1", "rahul", "b1", "vikram", "Parallel Parking", 92, SkillStatus.MASTERED.value, "Clean mirror checks and smooth angle."),
            ("p2", "rahul", "b2", "vikram", "Mock RTO Track Test", 95, SkillStatus.MASTERED.value, "Ready for permanent DL test."),
            ("p3", "aarav", "b3", "vikram", "Incline Clutch Control", 74, SkillStatus.COMPETENT.value, "Reduced rollback; keep steady throttle."),
            ("p4", "priya", "b4", "meera", "Lane Discipline", 78, SkillStatus.COMPETENT.value, "Good indicator timing on busy roads."),
            ("p5", "ananya", None, "anjali", "Figure-8 Balance", 62, SkillStatus.PRACTICING.value, "Steadier slow-speed throttle control."),
            ("p6", "neha", None, "ramesh", "Basic Steering & Braking", 58, SkillStatus.PRACTICING.value, "Practice smooth progressive braking."),
            ("p7", "rohan", "b8", "ramesh", "Highway Merging", 45, SkillStatus.NOT_STARTED.value, "Session cancelled; reschedule next week."),
            ("p8", "aarav", None, "vikram", "Night Headlight Etiquette", 81, SkillStatus.COMPETENT.value, "Consistent dipper use on oncoming lanes."),
        ]
        for key, s_key, b_key, i_key, skill, score, p_status, remarks in progress_specs:
            pk = _seed_uuid(school.id, "progress", key)
            _get_or_create(
                db,
                LessonProgress,
                pk,
                lambda pk=pk, s_key=s_key, b_key=b_key, i_key=i_key, skill=skill, score=score, p_status=p_status, remarks=remarks: LessonProgress(
                    id=pk,
                    school_id=school.id,
                    student_id=stu_map[s_key].id,
                    enrollment_id=enr_map[s_key].id,
                    booking_id=bkg_map[b_key].id if b_key else None,
                    instructor_id=inst_map[i_key].id,
                    skill_area=skill,
                    score=score,
                    status=p_status,
                    instructor_remarks=f"{remarks} {SEED_TAG}",
                    evaluated_at=_utc_slot(ref_day - timedelta(days=1), 12),
                ),
                summary,
                "lesson_progress",
            )

        # 9. Invoices (6) & Payments (8) with exact Decimal GST breakdown across last 3 months
        invoice_specs = [
            # (key, stu_key, inv_no, disc, govt_fee, interstate, due_days, status, paid_entries)
            ("i1", "rahul", "DSDEMO-INV-01", Decimal("0.00"), Decimal("500.00"), False, -30, InvoiceStatus.PAID.value, [
                ("pay1", Decimal("1.0"), PaymentMethod.UPI.value, PaymentStatus.COMPLETED.value, _month_shift(ref_day, 2), "UPI-DSDEMO-001"),
            ]),
            ("i2", "aarav", "DSDEMO-INV-02", Decimal("0.00"), Decimal("1000.00"), False, 7, InvoiceStatus.PARTIALLY_PAID.value, [
                ("pay2", Decimal("0.45"), PaymentMethod.CARD.value, PaymentStatus.COMPLETED.value, _month_shift(ref_day, 1), "CARD-DSDEMO-002"),
                ("pay3", Decimal("0.20"), PaymentMethod.UPI.value, PaymentStatus.COMPLETED.value, ref_day - timedelta(days=10), "UPI-DSDEMO-003"),
            ]),
            ("i3", "priya", "DSDEMO-INV-03", Decimal("500.00"), Decimal("500.00"), False, -2, InvoiceStatus.PAID.value, [
                ("pay4", Decimal("1.0"), PaymentMethod.BANK_TRANSFER.value, PaymentStatus.COMPLETED.value, _month_shift(ref_day, 1), "NEFT-DSDEMO-004"),
            ]),
            ("i4", "ananya", "DSDEMO-INV-04", Decimal("0.00"), Decimal("400.00"), True, 12, InvoiceStatus.PARTIALLY_PAID.value, [
                ("pay5", Decimal("0.55"), PaymentMethod.CASH.value, PaymentStatus.COMPLETED.value, ref_day - timedelta(days=5), "CASH-DSDEMO-005"),
            ]),
            ("i5", "rohan", "DSDEMO-INV-05", Decimal("300.00"), Decimal("0.00"), False, -12, InvoiceStatus.OVERDUE.value, [
                ("pay6", Decimal("0.50"), PaymentMethod.ONLINE.value, PaymentStatus.PENDING.value, ref_day - timedelta(days=15), "ONL-DSDEMO-006"),
            ]),
            ("i6", "neha", "DSDEMO-INV-06", Decimal("0.00"), Decimal("500.00"), False, 15, InvoiceStatus.ISSUED.value, [
                ("pay7", Decimal("0.30"), PaymentMethod.UPI.value, PaymentStatus.COMPLETED.value, ref_day - timedelta(days=2), "UPI-DSDEMO-007"),
                ("pay8", Decimal("0.70"), PaymentMethod.BANK_TRANSFER.value, PaymentStatus.PENDING.value, ref_day, "NEFT-DSDEMO-008"),
            ]),
        ]
        for inv_key, s_key, inv_no, disc, govt_fee, interstate, due_offset, inv_status, pay_list in invoice_specs:
            base_fee = enr_map[s_key].agreed_fee
            bd = calculate_fee_breakdown(
                base_fee=base_fee,
                discount_amount=disc,
                gst_rate=Decimal("18.00"),
                govt_fee=govt_fee,
                is_interstate=interstate,
            )
            # Compute completed amount paid accurately from completed payment entries.
            computed_paid = Decimal("0.00")
            pay_rows_to_add = []
            for p_key, fraction, method, p_status, p_date, tx_ref in pay_list:
                amt = (bd.total_payable * fraction).quantize(Decimal("0.01"))
                if fraction == Decimal("1.0"):
                    amt = bd.total_payable
                if p_status == PaymentStatus.COMPLETED.value:
                    computed_paid += amt
                pay_rows_to_add.append((p_key, amt, method, p_status, p_date, tx_ref))
            balance_due = max(Decimal("0.00"), (bd.total_payable - computed_paid).quantize(Decimal("0.01")))

            inv_pk = _seed_uuid(school.id, "invoice", inv_key)
            inv = _get_or_create(
                db,
                Invoice,
                inv_pk,
                lambda inv_pk=inv_pk, s_key=s_key, inv_no=inv_no, bd=bd, computed_paid=computed_paid, balance_due=balance_due, due_offset=due_offset, inv_status=inv_status, interstate=interstate: Invoice(
                    id=inv_pk,
                    school_id=school.id,
                    student_id=stu_map[s_key].id,
                    enrollment_id=enr_map[s_key].id,
                    invoice_number=inv_no,
                    subtotal=bd.base_fee,
                    discount_amount=bd.discount_amount,
                    tax_amount=bd.total_tax,
                    total_amount=bd.total_payable,
                    amount_paid=computed_paid,
                    balance_due=balance_due,
                    due_date=ref_day + timedelta(days=due_offset),
                    gst_rate=bd.gst_rate,
                    cgst_amount=bd.cgst_amount,
                    sgst_amount=bd.sgst_amount,
                    igst_amount=bd.igst_amount,
                    govt_fee=bd.govt_fee,
                    is_interstate=interstate,
                    status=inv_status,
                    notes=f"Authoritative GST invoice {SEED_TAG}",
                ),
                summary,
                "invoices",
            )
            for p_key, amt, method, p_status, p_date, tx_ref in pay_rows_to_add:
                p_pk = _seed_uuid(school.id, "payment", p_key)
                _get_or_create(
                    db,
                    Payment,
                    p_pk,
                    lambda p_pk=p_pk, s_key=s_key, inv=inv, p_key=p_key, amt=amt, method=method, p_status=p_status, p_date=p_date, tx_ref=tx_ref, bd=bd, interstate=interstate: Payment(
                        id=p_pk,
                        school_id=school.id,
                        student_id=stu_map[s_key].id,
                        invoice_id=inv.id,
                        receipt_number=f"DSDEMO-RCP-{p_key.upper()}",
                        amount=amt,
                        base_amount=bd.base_fee,
                        discount_amount=bd.discount_amount,
                        taxable_amount=bd.taxable_amount,
                        gst_rate=bd.gst_rate,
                        cgst_amount=bd.cgst_amount,
                        sgst_amount=bd.sgst_amount,
                        igst_amount=bd.igst_amount,
                        govt_fee=bd.govt_fee,
                        is_interstate=interstate,
                        verification_status="verified" if p_status == PaymentStatus.COMPLETED.value else "pending",
                        currency="INR",
                        method=method,
                        status=p_status,
                        transaction_reference=tx_ref,
                        paid_at=_utc_slot(p_date, 11, 30),
                        recorded_by_id=owner.id,
                        notes=f"Synthetic demo payment {SEED_TAG}",
                    ),
                    summary,
                    "payments",
                )

        # 10. Expenses (6)
        expense_specs = [
            ("ex1", "fuel", "Fleet petrol & CNG refill (Batch A)", Decimal("8450.00"), PaymentMethod.CARD.value, ref_day - timedelta(days=3), "DSDEMO-EXP-01"),
            ("ex2", "salary", "Monthly instructor allowance advance", Decimal("18000.00"), PaymentMethod.BANK_TRANSFER.value, ref_day - timedelta(days=8), "DSDEMO-EXP-02"),
            ("ex3", "maintenance", "WagonR clutch plate & labour estimate", Decimal("6200.00"), PaymentMethod.UPI.value, ref_day - timedelta(days=5), "DSDEMO-EXP-03"),
            ("ex4", "rent", "Training office & ground monthly rent", Decimal("15000.00"), PaymentMethod.BANK_TRANSFER.value, _month_shift(ref_day, 1), "DSDEMO-EXP-04"),
            ("ex5", "utilities", "Electricity & high-speed internet bill", Decimal("2450.00"), PaymentMethod.UPI.value, ref_day - timedelta(days=11), "DSDEMO-EXP-05"),
            ("ex6", "other", "Office supplies, logbooks & cones", Decimal("1850.00"), PaymentMethod.CASH.value, ref_day - timedelta(days=14), "DSDEMO-EXP-06"),
        ]
        for key, cat, desc, amt, method, exp_date, ref_no in expense_specs:
            pk = _seed_uuid(school.id, "expense", key)
            _get_or_create(
                db,
                Expense,
                pk,
                lambda pk=pk, cat=cat, desc=desc, amt=amt, method=method, exp_date=exp_date, ref_no=ref_no: Expense(
                    id=pk,
                    school_id=school.id,
                    category=cat,
                    description=desc,
                    amount=amt,
                    payment_method=method,
                    expense_date=exp_date,
                    reference_number=ref_no,
                    notes=f"Synthetic operating expense {SEED_TAG}",
                    created_by_id=owner.id,
                    is_archived=False,
                ),
                summary,
                "expenses",
            )

        # 11. Maintenance Records (6)
        maint_specs = [
            ("m1", "v1", "service", "Periodic 20,000 km engine oil & filter service", ref_day - timedelta(days=40), ref_day + timedelta(days=140), Decimal("4500.00"), 22800, "Deccan Auto Service", "completed"),
            ("m2", "v2", "insurance", "Comprehensive motor insurance renewal quote", ref_day + timedelta(days=5), ref_day + timedelta(days=370), Decimal("9800.00"), 14200, "SafeDrive General", "scheduled"),
            ("m3", "v3", "puc", "Annual emission & PUC check", ref_day - timedelta(days=60), ref_day + timedelta(days=22), Decimal("250.00"), 8400, "GreenCheck PUC", "completed"),
            ("m4", "v4", "inspection", "EV battery health & brake pad inspection", ref_day - timedelta(days=12), ref_day + timedelta(days=120), Decimal("1200.00"), 9300, "Tata EV Care", "completed"),
            ("m5", "v5", "repair", "Clutch plate & dual-control cable replacement", ref_day - timedelta(days=2), ref_day + timedelta(days=90), Decimal("6200.00"), 41200, "Metro Motors Workshop", "in_progress"),
            ("m6", "v6", "tyre", "Front & rear scooter tyre replacement", ref_day + timedelta(days=7), ref_day + timedelta(days=365), Decimal("2600.00"), 19800, "City Tyre Hub", "scheduled"),
        ]
        for key, v_key, cat, desc, s_date, next_date, cost, odo, provider, status in maint_specs:
            pk = _seed_uuid(school.id, "maintenance", key)
            _get_or_create(
                db,
                MaintenanceRecord,
                pk,
                lambda pk=pk, v_key=v_key, cat=cat, desc=desc, s_date=s_date, next_date=next_date, cost=cost, odo=odo, provider=provider, status=status: MaintenanceRecord(
                    id=pk,
                    school_id=school.id,
                    vehicle_id=veh_map[v_key].id,
                    category=cat,
                    description=desc,
                    service_date=s_date,
                    next_service_date=next_date,
                    cost=cost,
                    odometer_km=odo,
                    provider=provider,
                    status=status,
                    notes=f"Synthetic maintenance log {SEED_TAG}",
                    created_by_id=owner.id,
                    is_archived=False,
                ),
                summary,
                "maintenance_records",
            )

        # 12. Licence Applications (6)
        licence_specs = [
            ("l1", "rahul", LicenceType.PERMANENT.value, "LMV", "DSDEMO-APP-01", "Pune RTO (MH-12)", ref_day - timedelta(days=25), ref_day - timedelta(days=12), ref_day - timedelta(days=10), LicenceTestResult.PASSED.value, "MH12-2026-DS0001", ref_day - timedelta(days=5), ref_day + timedelta(days=3650), LicenceStatus.ISSUED.value),
            ("l2", "aarav", LicenceType.PERMANENT.value, "LMV", "DSDEMO-APP-02", "Pune RTO (MH-12)", ref_day - timedelta(days=10), ref_day + timedelta(days=8), ref_day + timedelta(days=10), LicenceTestResult.PENDING.value, None, None, None, LicenceStatus.TEST_SCHEDULED.value),
            ("l3", "priya", LicenceType.LEARNER.value, "LMV-AT", "DSDEMO-APP-03", "Pimpri RTO (MH-14)", ref_day - timedelta(days=20), ref_day - timedelta(days=16), ref_day - timedelta(days=15), LicenceTestResult.PASSED.value, "MH14-LL-DS0003", ref_day - timedelta(days=14), ref_day + timedelta(days=22), LicenceStatus.ISSUED.value),
            ("l4", "ananya", LicenceType.LEARNER.value, "MCWG", "DSDEMO-APP-04", "Pune RTO (MH-12)", ref_day - timedelta(days=7), ref_day + timedelta(days=3), None, LicenceTestResult.PENDING.value, None, None, None, LicenceStatus.SLOT_BOOKED.value),
            ("l5", "rohan", LicenceType.RENEWAL.value, "LMV", "DSDEMO-APP-05", "Pune RTO (MH-12)", ref_day - timedelta(days=18), None, None, LicenceTestResult.PENDING.value, None, None, None, LicenceStatus.UNDER_REVIEW.value),
            ("l6", "neha", LicenceType.LEARNER.value, "LMV", "DSDEMO-APP-06", "Pimpri RTO (MH-14)", ref_day - timedelta(days=3), None, None, LicenceTestResult.PENDING.value, None, None, None, LicenceStatus.SUBMITTED.value),
        ]
        for key, s_key, l_type, v_cls, app_no, rto, app_d, slot_d, test_d, test_res, lic_no, iss_d, exp_d, l_status in licence_specs:
            pk = _seed_uuid(school.id, "licence", key)
            _get_or_create(
                db,
                LicenceApplication,
                pk,
                lambda pk=pk, s_key=s_key, l_type=l_type, v_cls=v_cls, app_no=app_no, rto=rto, app_d=app_d, slot_d=slot_d, test_d=test_d, test_res=test_res, lic_no=lic_no, iss_d=iss_d, exp_d=exp_d, l_status=l_status: LicenceApplication(
                    id=pk,
                    school_id=school.id,
                    student_id=stu_map[s_key].id,
                    licence_type=l_type,
                    vehicle_class=v_cls,
                    application_number=app_no,
                    rto_office=rto,
                    application_date=app_d,
                    slot_date=slot_d,
                    test_date=test_d,
                    test_result=test_res,
                    licence_number=lic_no,
                    issue_date=iss_d,
                    expiry_date=exp_d,
                    status=l_status,
                    notes=f"Synthetic licence tracking {SEED_TAG}",
                ),
                summary,
                "licence_applications",
            )

        if dry_run:
            db.rollback()
        else:
            db.commit()
    except Exception:
        db.rollback()
        raise

    return summary


def cleanup_demo_data(
    db: Session,
    *,
    school_id: uuid.UUID,
    owner_email: str | None = None,
    confirm_cleanup: bool = False,
    settings: Settings | None = None,
) -> SeedSummary:
    """Delete ONLY synthetic records created by SEED_BATCH_ID for the target school."""
    cfg = settings or get_settings()
    _assert_dev_environment(cfg)
    if not confirm_cleanup:
        raise SeedGuardError("Explicit confirmation (confirm_cleanup=True / --confirm-cleanup) is required.")

    school, owner = verify_target_school_and_owner(db, school_id, owner_email=owner_email)
    courses, instructors, staff, vehicles, students, enquiries = _seed_key_maps()
    bookings = [f"b{i}" for i in range(1, 9)]
    progress = [f"p{i}" for i in range(1, 9)]
    invoices = [f"i{i}" for i in range(1, 7)]
    payments = [f"pay{i}" for i in range(1, 9)]
    expenses = [f"ex{i}" for i in range(1, 7)]
    maintenance = [f"m{i}" for i in range(1, 7)]
    licences = [f"l{i}" for i in range(1, 7)]

    summary = SeedSummary(
        school_id=str(school.id),
        school_name=school.name,
        owner_user_id=str(owner.id),
    )

    def del_ids(model_cls, kind: str, keys: list[str], bucket: str, tenant_scoped: bool = True):
        ids = [_seed_uuid(school.id, kind, k) for k in keys]
        stmt = delete(model_cls).where(model_cls.id.in_(ids))
        if tenant_scoped:
            stmt = stmt.where(model_cls.school_id == school.id)
        res = db.execute(stmt)
        summary.deleted[bucket] = res.rowcount or 0

    try:
        # Delete strictly in reverse FK dependency order!
        del_ids(LessonProgress, "progress", progress, "lesson_progress")
        del_ids(Booking, "booking", bookings, "bookings")
        del_ids(EnquiryNote, "enquiry_note", enquiries, "enquiry_notes")
        del_ids(Enquiry, "enquiry", enquiries, "enquiries")
        del_ids(LicenceApplication, "licence", licences, "licence_applications")
        del_ids(Payment, "payment", payments, "payments")
        del_ids(Invoice, "invoice", invoices, "invoices")
        del_ids(Enrollment, "enrollment", students, "enrollments")
        del_ids(Student, "student", students, "students")
        del_ids(MaintenanceRecord, "maintenance", maintenance, "maintenance_records")
        del_ids(Vehicle, "vehicle", vehicles, "vehicles")
        del_ids(Expense, "expense", expenses, "expenses")
        del_ids(Instructor, "instructor", instructors, "instructors")
        del_ids(Course, "course", courses, "courses")
        del_ids(SchoolMember, "staff_member", staff, "staff_members")
        # Only delete deterministic profile-only staff users (never real Supabase Auth users!).
        staff_user_ids = [_seed_uuid(school.id, "staff_user", k) for k in staff]
        res_u = db.execute(
            delete(User).where(
                User.id.in_(staff_user_ids),
                User.is_super_admin.is_(False),
            )
        )
        summary.deleted["staff_users"] = res_u.rowcount or 0
        db.commit()
    except Exception:
        db.rollback()
        raise

    return summary

