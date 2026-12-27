/**
 * DriveSaarthi API Mappers (FastAPI snake_case <-> Frontend UI models)
 * ---------------------------------------------------------------------------
 * Converts real Pydantic v2 JSON payloads into the existing dashboard UI types
 * without altering backend schemas or redesigning frontend components.
 */

import { DEFAULT_SKILLS } from "@/services/owner-mock.service";
import {
  BackendBookingStatus,
  BackendLicenceStatus,
  BackendPaymentMethod,
  BackendPaymentStatus,
  BackendStudentStatus,
  BackendVehicleCategory,
  BackendVehicleStatus,
  BookingReadApi,
  CourseReadApi,
  InstructorReadApi,
  LicenceApplicationReadApi,
  NotificationReadApi,
  PaymentReadApi,
  RevenueReportResponseApi,
  SchoolMemberRead,
  SchoolRead,
  StudentReadApi,
  VehicleReadApi,
} from "@/types/api";
import {
  ActivityRecord,
  CourseCategory,
  CourseRecord,
  InstructorRecord,
  LessonRecord,
  LessonStatus,
  LicenceRecord,
  LicenceStatus,
  MonthlyMetricPoint,
  PaymentMode,
  PaymentRecord,
  PaymentStatus,
  SchoolSettings,
  StaffRecord,
  StudentRecord,
  StudentStatus,
  VehicleRecord,
  VehicleStatus,
} from "@/types/owner";

function toCourseCategory(cat: BackendVehicleCategory): CourseCategory {
  switch (cat) {
    case "two_wheeler":
      return "Two-Wheeler";
    case "refresher":
      return "Refresher";
    case "four_wheeler":
      return "Car Learner";
    default:
      return "Car + Licence";
  }
}

export function mapCourseFromApi(c: CourseReadApi): CourseRecord {
  return {
    id: c.id,
    name: c.name,
    category: toCourseCategory(c.vehicle_category),
    description: c.description ?? "",
    fee: Number(c.base_fee) || 0,
    durationDays: c.duration_days,
    durationLabel: `${c.duration_days} days`,
    totalLessons: c.total_lessons,
    lessonDurationMin: c.lesson_duration_minutes,
    includes: c.includes_licence_assistance
      ? "Practical training + RTO licence assistance"
      : "Practical driving training",
    status: c.is_active ? "Active" : "Inactive",
  };
}

export function mapInstructorFromApi(
  i: InstructorReadApi,
  assignedVehicleId = ""
): InstructorRecord {
  const specs = Array.isArray(i.specializations) && i.specializations.length > 0
    ? i.specializations.join(", ")
    : "Car Learner";
  const wh = (i.working_hours ?? {}) as {
    shift_start?: string;
    shift_end?: string;
    days?: string[];
  };
  return {
    id: i.id,
    name: i.full_name,
    phone: i.phone,
    email: i.email ?? "",
    shiftStart: wh.shift_start || "06:00",
    shiftEnd: wh.shift_end || "14:00",
    workingDays: Array.isArray(wh.days) && wh.days.length > 0
      ? wh.days
      : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    specialty: specs,
    isWoman: (i.gender ?? "").toLowerCase() === "female",
    experienceYears: 0,
    rating: 0,
    assignedVehicleId,
    status: i.is_active ? "Available" : "Off Duty",
    loginIdentifier: i.email ?? undefined,
    accountStatus: (i.has_login_account ?? Boolean(i.user_id))
      ? ((i.login_active ?? i.is_active) ? "Active" : "Inactive")
      : "Not Created",
  };
}

function toVehicleStatus(status: BackendVehicleStatus): VehicleStatus {
  switch (status) {
    case "maintenance":
      return "Maintenance";
    case "inactive":
      return "Maintenance";
    default:
      return "Available";
  }
}

export function mapVehicleFromApi(v: VehicleReadApi): VehicleRecord {
  const fuel =
    v.fuel_type?.toLowerCase() === "cng"
      ? "CNG"
      : v.fuel_type?.toLowerCase() === "electric"
      ? "Electric"
      : "Petrol";

  return {
    id: v.id,
    reg: v.registration_number,
    model: `${v.make} ${v.model}`.trim(),
    type: v.vehicle_type === "two_wheeler" ? "Scooter" : "Car",
    fuelType: fuel,
    year: v.year ?? new Date().getFullYear(),
    odometerKm: v.odometer_km ?? 0,
    status: toVehicleStatus(v.status),
    assignedInstructorId: v.assigned_instructor_id ?? "",
    insuranceExpiry: v.insurance_expiry ?? "",
    pucExpiry: v.puc_expiry ?? "",
    fitnessExpiry: v.fitness_expiry ?? "",
    nextServiceKm: v.next_service_due_km ?? 0,
    nextServiceDate: v.last_service_date ?? "",
    maintenanceRecords: [],
  };
}

function toStudentStatus(status: BackendStudentStatus): StudentStatus {
  switch (status) {
    case "inquiry":
      return "Pending Admission";
    case "completed":
      return "Completed";
    case "on_hold":
      return "Pending Docs";
    case "dropped":
      return "Inactive";
    default:
      return "Active";
  }
}

export function mapStudentFromApi(s: StudentReadApi): StudentRecord {
  return {
    id: s.id,
    admissionNumber: s.admission_number,
    admissionStatus: s.admission_status,
    batchName: s.batch_name,
    section: s.section,
    enrollmentId: s.enrollment_id ?? undefined,
    name: s.full_name,
    phone: s.phone,
    email: s.email ?? "",
    address: [s.address, s.city, s.state].filter(Boolean).join(", "),
    courseId: s.course_id ?? "",
    course: s.course_name ?? (s.status === "inquiry" ? "Enquiry" : "Not Enrolled"),
    enrolledDate: s.admission_date,
    totalFee: Number(s.agreed_fee ?? 0) || 0,
    lessonsDone: s.completed_lessons ?? 0,
    lessonsTotal: s.total_lessons ?? 0,
    instructorId: s.assigned_instructor_id ?? undefined,
    notes: s.notes ?? "",
    status: toStudentStatus(s.status),
    accountStatus: s.user_id ? "Active Account" : "Login Not Created",
    skills: { ...DEFAULT_SKILLS },
  };
}

function toLessonStatus(status: BackendBookingStatus): LessonStatus {
  switch (status) {
    case "in_progress":
      return "In Progress";
    case "completed":
      return "Completed";
    case "cancelled":
    case "no_show":
      return "Cancelled";
    default:
      return "Scheduled";
  }
}

export function mapBookingToLesson(
  b: BookingReadApi,
  lookups: {
    students: Map<string, StudentRecord>;
    instructors: Map<string, InstructorRecord>;
    vehicles: Map<string, VehicleRecord>;
    courses: Map<string, CourseRecord>;
  }
): LessonRecord {
  const start = new Date(b.scheduled_start);
  const end = new Date(b.scheduled_end);
  const pad = (n: number) => String(n).padStart(2, "0");
  const date = Number.isNaN(start.getTime())
    ? b.scheduled_start.slice(0, 10)
    : `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`;
  const startTime = Number.isNaN(start.getTime())
    ? "09:00"
    : `${pad(start.getHours())}:${pad(start.getMinutes())}`;
  const durationMin =
    !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())
      ? Math.max(15, Math.round((end.getTime() - start.getTime()) / 60000))
      : 60;

  const student = lookups.students.get(b.student_id);
  const instructor = lookups.instructors.get(b.instructor_id);
  const vehicle = b.vehicle_id ? lookups.vehicles.get(b.vehicle_id) : undefined;
  const course = student?.courseId ? lookups.courses.get(student.courseId) : undefined;

  return {
    id: b.id,
    date,
    startTime,
    durationMin,
    studentId: b.student_id,
    student: student?.name ?? "Student",
    instructorId: b.instructor_id,
    instructor: instructor?.name ?? "Instructor",
    vehicleId: b.vehicle_id ?? "",
    vehicle: vehicle?.reg ?? "Unassigned",
    courseId: course?.id ?? "",
    course: course?.name ?? student?.course ?? "Driving Lesson",
    pickup: b.pickup_location ?? "School Branch",
    notes: b.instructor_notes ?? undefined,
    feedback: b.student_feedback ?? undefined,
    status: toLessonStatus(b.status),
  };
}

function toPaymentMode(method: BackendPaymentMethod): PaymentMode {
  switch (method) {
    case "cash":
      return "Cash";
    case "card":
      return "Card";
    case "bank_transfer":
    case "cheque":
      return "Bank Transfer";
    default:
      return "UPI";
  }
}

function toPaymentStatus(status: BackendPaymentStatus): PaymentStatus {
  switch (status) {
    case "completed":
      return "Paid";
    case "pending":
      return "Pending";
    default:
      return "Part Paid";
  }
}

export function mapPaymentFromApi(
  p: PaymentReadApi,
  students: Map<string, StudentRecord>
): PaymentRecord {
  const student = students.get(p.student_id);
  const totalAmount = Number(p.amount) || 0;
  const govtFee = Number(p.govt_fee ?? 0) || 0;
  const cgst = Number(p.cgst_amount ?? 0) || 0;
  const sgst = Number(p.sgst_amount ?? 0) || 0;
  const igst = Number(p.igst_amount ?? 0) || 0;
  const gstAmount = cgst + sgst + igst;
  const gstRate = Number(p.gst_rate ?? 0) || 0;
  const schoolFee =
    p.taxable_amount !== undefined && p.taxable_amount !== null
      ? Number(p.taxable_amount) || 0
      : Math.max(0, totalAmount - gstAmount - govtFee);

  return {
    id: p.id,
    receipt: p.receipt_number,
    date: p.paid_at.slice(0, 10),
    studentId: p.student_id,
    student: student?.name ?? "Student",
    course: student?.course ?? "Driving Course",
    schoolFee,
    govtFee,
    gstRate,
    gstAmount,
    mode: toPaymentMode(p.method),
    reference: p.transaction_reference ?? undefined,
    notes: p.notes ?? undefined,
    status: toPaymentStatus(p.status),
  };
}

function toLicenceStatus(status: BackendLicenceStatus): LicenceStatus {
  switch (status) {
    case "submitted":
    case "under_review":
      return "Applied";
    case "slot_booked":
    case "test_scheduled":
      return "Test Scheduled";
    case "passed":
    case "issued":
      return "Approved";
    case "failed":
    case "rejected":
    case "expired":
      return "Rejected";
    default:
      return "Not Applied";
  }
}

export function mapLicenceFromApi(
  l: LicenceApplicationReadApi,
  students: Map<string, StudentRecord>
): LicenceRecord {
  const student = students.get(l.student_id);
  const type =
    l.licence_type === "learner" ? "LL" : l.licence_type === "permanent" ? "DL" : "Both";
  return {
    id: l.id,
    studentId: l.student_id,
    student: student?.name ?? "Student",
    licenceType: type,
    applicationNumber: l.application_number ?? "",
    llNumber: type === "LL" ? l.licence_number ?? "" : "",
    dlNumber: type === "DL" ? l.licence_number ?? "" : "",
    applicationDate: l.application_date ?? "",
    llIssuedDate: type === "LL" ? l.issue_date ?? "" : "",
    testDate: l.test_date ?? "",
    testSlot: l.slot_date ?? "",
    testResult:
      l.test_result === "passed"
        ? "Passed"
        : l.test_result === "failed"
        ? "Failed"
        : "Pending",
    dlIssuedDate: type === "DL" ? l.issue_date ?? "" : "",
    expiryDate: l.expiry_date ?? "",
    status: toLicenceStatus(l.status),
    notes: l.notes ?? "",
  };
}

export function mapMemberToStaff(m: SchoolMemberRead): StaffRecord {
  const hasLogin = m.has_login_account ?? true;
  return {
    id: m.id,
    name: m.user_full_name ?? m.user_email ?? "School Member",
    email: m.user_email ?? "",
    phone: m.user_phone ?? "",
    roleTitle: m.role.replace(/_/g, " "),
    permissions:
      m.role === "school_owner" || m.role === "super_admin"
        ? ["students", "inquiries", "bookings", "payments", "attendance", "licences"]
        : ["students", "inquiries", "bookings"],
    status: m.is_active ? "Active" : "Inactive",
    joinedDate: m.joined_at.slice(0, 10),
    loginIdentifier: m.user_email ?? undefined,
    accountStatus: hasLogin ? (m.is_active ? "Active" : "Inactive") : "Not Created",
  };
}

export function mapSchoolToSettings(
  school: SchoolRead,
  prev: SchoolSettings
): SchoolSettings {
  const padHour = (h: number | undefined, fallback: string) =>
    typeof h === "number" && Number.isFinite(h)
      ? `${String(Math.max(0, Math.min(24, h))).padStart(2, "0")}:00`
      : fallback;
  return {
    ...prev,
    schoolName: school.name,
    email: school.email ?? "",
    phone: school.phone ?? "",
    address: school.address ?? "",
    city: school.city ?? "",
    openTime: padHour(school.lesson_open_hour, prev.openTime),
    closeTime: padHour(school.lesson_close_hour, prev.closeTime),
    gstRate:
      school.default_gst_rate !== undefined
        ? Number(school.default_gst_rate)
        : prev.gstRate,
    extraLessonFee:
      school.extra_lesson_fee !== undefined
        ? Number(school.extra_lesson_fee)
        : prev.extraLessonFee,
    lateCancelHours:
      school.late_cancel_hours !== undefined
        ? Number(school.late_cancel_hours)
        : prev.lateCancelHours,
  };
}

export function mapRevenueSeriesFromApi(
  report: RevenueReportResponseApi
): MonthlyMetricPoint[] {
  return report.by_month.map((item) => ({
    month: item.period,
    schoolFees: Math.round((Number(item.amount) || 0) / 1000),
    govtFees: 0,
    enrollments: item.payment_count,
  }));
}

export function mapNotificationToActivity(n: NotificationReadApi): ActivityRecord {
  const kind: ActivityRecord["kind"] =
    n.category === "payment_due"
      ? "payment"
      : n.category === "booking_reminder"
      ? "lesson"
      : n.category === "licence_update"
      ? "licence"
      : n.category === "document_expiry"
      ? "fleet"
      : "settings";
  return {
    id: n.id,
    title: n.title,
    detail: n.message,
    timestamp: n.created_at.slice(0, 10),
    kind,
  };
}

// ---------------- REVERSE MAPPERS (Frontend -> FastAPI payloads) ----------------

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string | undefined | null): value is string {
  return Boolean(value && UUID_RE.test(value));
}

export function mapCourseCategoryToApi(cat: CourseCategory): BackendVehicleCategory {
  switch (cat) {
    case "Two-Wheeler":
      return "two_wheeler";
    case "Refresher":
      return "refresher";
    case "Car + Licence":
    case "Car Learner":
    default:
      return "four_wheeler";
  }
}

export function makeCourseCode(name: string): string {
  const slug = name
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 18);
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${slug || "COURSE"}-${suffix}`;
}

export function splitVehicleMakeModel(combined: string): { make: string; model: string } {
  const parts = combined.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return { make: parts[0] || "Vehicle", model: parts[0] || "Model" };
  }
  return { make: parts[0], model: parts.slice(1).join(" ") };
}

export function mapVehicleStatusToApi(status: VehicleStatus): BackendVehicleStatus {
  return status === "Maintenance" ? "maintenance" : "active";
}

export function mapLessonStatusToApi(status: LessonStatus): BackendBookingStatus {
  switch (status) {
    case "In Progress":
      return "in_progress";
    case "Completed":
      return "completed";
    case "Cancelled":
      return "cancelled";
    default:
      return "scheduled";
  }
}

export function toIsoWindow(
  dateStr: string,
  startTime: string,
  durationMin: number
): { scheduled_start: string; scheduled_end: string } {
  const safeTime = /^\d{2}:\d{2}$/.test(startTime) ? startTime : "09:00";
  const start = new Date(`${dateStr}T${safeTime}:00`);
  const validStart = Number.isNaN(start.getTime()) ? new Date() : start;
  const end = new Date(validStart.getTime() + Math.max(15, durationMin || 45) * 60000);
  return {
    scheduled_start: validStart.toISOString(),
    scheduled_end: end.toISOString(),
  };
}

export function mapPaymentModeToApi(mode: PaymentMode): BackendPaymentMethod {
  switch (mode) {
    case "Cash":
      return "cash";
    case "Card":
      return "card";
    case "Bank Transfer":
      return "bank_transfer";
    default:
      return "upi";
  }
}

export function mapLicenceTypeToApi(
  type: LicenceRecord["licenceType"]
): "learner" | "permanent" | "renewal" {
  return type === "DL" ? "permanent" : "learner";
}

export function mapLicenceStatusToApi(status: LicenceStatus): BackendLicenceStatus {
  switch (status) {
    case "Applied":
      return "submitted";
    case "Test Scheduled":
      return "test_scheduled";
    case "Approved":
      return "issued";
    case "Rejected":
      return "rejected";
    default:
      return "draft";
  }
}

export function mapEnquiryStatusToApi(
  status: string
): "new" | "assigned" | "in_progress" | "responded" | "closed" | "contacted" | "follow_up" | "admission_interested" | "converted" | "lost" {
  switch (status) {
    case "Assigned":
      return "assigned";
    case "In Progress":
      return "in_progress";
    case "Responded":
      return "responded";
    case "Closed":
      return "closed";
    case "Contacted":
      return "contacted";
    case "Follow-up":
      return "follow_up";
    case "Admission Interested":
      return "admission_interested";
    case "Converted":
      return "converted";
    case "Lost":
      return "lost";
    default:
      return "new";
  }
}

export function mapEnquiryStatusFromApi(
  status:
    | "new"
    | "assigned"
    | "in_progress"
    | "responded"
    | "closed"
    | "contacted"
    | "follow_up"
    | "admission_interested"
    | "converted"
    | "lost"
): "New" | "Assigned" | "In Progress" | "Responded" | "Closed" | "Contacted" | "Follow-up" | "Admission Interested" | "Converted" | "Lost" {
  switch (status) {
    case "assigned":
      return "Assigned";
    case "in_progress":
      return "In Progress";
    case "responded":
      return "Responded";
    case "closed":
      return "Closed";
    case "contacted":
      return "Contacted";
    case "follow_up":
      return "Follow-up";
    case "admission_interested":
      return "Admission Interested";
    case "converted":
      return "Converted";
    case "lost":
      return "Lost";
    default:
      return "New";
  }
}

export function mapMaintCategoryToApi(
  type: string
): "service" | "repair" | "tyre" | "fuel" | "insurance" | "puc" | "inspection" | "other" {
  const lower = type.toLowerCase();
  if (lower.includes("fuel")) return "fuel";
  if (lower.includes("insur")) return "insurance";
  if (lower.includes("repair") || lower.includes("break")) return "repair";
  if (lower.includes("tyre")) return "tyre";
  if (lower.includes("puc")) return "puc";
  if (lower.includes("inspect")) return "inspection";
  if (lower.includes("service")) return "service";
  return "other";
}


