/**
 * Shared TypeScript types matching FastAPI Pydantic v2 schemas (`/api/v1`).
 */

export type BackendUserRole =
  | "super_admin"
  | "school_owner"
  | "staff"
  | "instructor"
  | "student";

export type BackendSubscriptionStatus =
  | "trial"
  | "active"
  | "past_due"
  | "suspended"
  | "cancelled";

export type BackendVehicleCategory =
  | "two_wheeler"
  | "three_wheeler"
  | "four_wheeler"
  | "commercial"
  | "refresher"
  | "custom";

export type BackendTransmissionType = "manual" | "automatic" | "electric";
export type BackendVehicleStatus = "active" | "maintenance" | "inactive";
export type BackendStudentStatus =
  | "inquiry"
  | "active"
  | "on_hold"
  | "completed"
  | "dropped";
export type BackendEnrollmentStatus = "active" | "paused" | "completed" | "cancelled";
export type BackendBookingStatus =
  | "scheduled"
  | "confirmed"
  | "in_progress"
  | "completed"
  | "cancelled"
  | "no_show";
export type BackendSkillStatus =
  | "not_started"
  | "practicing"
  | "competent"
  | "mastered";
export type BackendLicenceType =
  | "learner"
  | "permanent"
  | "renewal"
  | "duplicate"
  | "endorsement";
export type BackendLicenceStatus =
  | "draft"
  | "submitted"
  | "under_review"
  | "slot_booked"
  | "test_scheduled"
  | "passed"
  | "failed"
  | "issued"
  | "rejected"
  | "expired";
export type BackendLicenceTestResult = "pending" | "passed" | "failed" | "absent";
export type BackendInvoiceStatus =
  | "draft"
  | "issued"
  | "partially_paid"
  | "paid"
  | "overdue"
  | "cancelled";
export type BackendPaymentMethod =
  | "cash"
  | "upi"
  | "card"
  | "bank_transfer"
  | "cheque"
  | "online";
export type BackendPaymentStatus = "pending" | "completed" | "failed" | "refunded";
export type BackendNotificationChannel = "in_app" | "email" | "sms" | "whatsapp";
export type BackendNotificationCategory =
  | "booking_reminder"
  | "payment_due"
  | "licence_update"
  | "document_expiry"
  | "progress_update"
  | "general";
export type BackendNotificationStatus =
  | "pending"
  | "scheduled"
  | "sent"
  | "failed"
  | "read";

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface MessageResponse {
  message: string;
}

export interface TimestampedApiRecord {
  id: string;
  created_at: string;
  updated_at: string;
}

// --- Auth ---
export interface BackendUserRead {
  id: string;
  auth_user_id: string;
  email: string;
  full_name: string;
  phone: string | null;
  avatar_url: string | null;
  is_active: boolean;
  is_super_admin: boolean;
  last_login_at: string | null;
  created_at: string;
}

export interface SchoolMembershipSummary {
  id: string;
  school_id: string;
  school_name: string;
  school_slug: string;
  role: BackendUserRole;
  is_active: boolean;
  joined_at: string;
}

export interface BackendAuthTokenResponse {
  access_token: string | null;
  refresh_token: string | null;
  token_type: string;
  expires_in: number | null;
  user: BackendUserRead;
  memberships: SchoolMembershipSummary[];
  email_confirmation_required: boolean;
}

export interface BackendCurrentUserResponse {
  user: BackendUserRead;
  memberships: SchoolMembershipSummary[];
}

// --- Schools ---
export interface SchoolRead extends TimestampedApiRecord {
  name: string;
  slug: string;
  registration_number: string | null;
  rto_code: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  country: string;
  lesson_open_hour?: number;
  lesson_close_hour?: number;
  operating_timezone?: string;
  late_cancel_hours?: number;
  extra_lesson_fee?: string;
  default_gst_rate?: string;
  subscription_plan: string;
  subscription_status: BackendSubscriptionStatus;
  is_active: boolean;
}

export interface SchoolMemberRead {
  id: string;
  school_id: string;
  user_id: string;
  user_email: string | null;
  user_full_name: string | null;
  user_phone?: string | null;
  role: BackendUserRole;
  is_active: boolean;
  has_login_account?: boolean;
  joined_at: string;
}

// --- Courses ---
export interface CourseReadApi extends TimestampedApiRecord {
  school_id: string;
  name: string;
  code: string;
  description: string | null;
  vehicle_category: BackendVehicleCategory;
  duration_days: number;
  total_lessons: number;
  lesson_duration_minutes: number;
  base_fee: string;
  includes_licence_assistance: boolean;
  syllabus: Array<Record<string, unknown>> | null;
  is_active: boolean;
}

// --- Instructors ---
export interface InstructorReadApi extends TimestampedApiRecord {
  school_id: string;
  user_id: string | null;
  employee_code: string;
  full_name: string;
  email: string | null;
  phone: string;
  gender?: string | null;
  licence_number: string;
  licence_expiry: string | null;
  specializations: string[] | null;
  hourly_rate: string;
  max_daily_lessons: number;
  working_hours: Record<string, unknown> | null;
  is_active: boolean;
  has_login_account?: boolean;
  login_active?: boolean;
}

// --- Vehicles ---
export interface VehicleReadApi extends TimestampedApiRecord {
  school_id: string;
  registration_number: string;
  make: string;
  model: string;
  year: number | null;
  vehicle_type: BackendVehicleCategory;
  transmission: BackendTransmissionType;
  fuel_type: string | null;
  dual_control: boolean;
  color: string | null;
  insurance_number: string | null;
  insurance_expiry: string | null;
  puc_expiry: string | null;
  fitness_expiry: string | null;
  last_service_date: string | null;
  odometer_km: number;
  next_service_due_km: number | null;
  status: BackendVehicleStatus;
  notes: string | null;
}

// --- Students & Enrollments ---
export interface StudentReadApi extends TimestampedApiRecord {
  school_id: string;
  user_id: string | null;
  admission_number: string;
  full_name: string;
  email: string | null;
  phone: string;
  date_of_birth: string | null;
  gender: string | null;
  blood_group: string | null;
  guardian_name: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  id_proof_type: string | null;
  id_proof_number: string | null;
  id_proof_document_path: string | null;
  photo_path: string | null;
  admission_date: string;
  status: BackendStudentStatus;
  notes: string | null;
  // Derived active enrollment summary from enrollments & courses tables
  enrollment_id?: string | null;
  course_id?: string | null;
  course_name?: string | null;
  assigned_instructor_id?: string | null;
  agreed_fee?: string;
  completed_lessons?: number;
  lesson_balance_adjusted?: number;
  extra_lessons_charged?: number;
  total_lessons?: number;
  remaining_lessons?: number;
  signature_document_path?: string | null;
  signed_at?: string | null;
}

export interface EnrollmentReadApi extends TimestampedApiRecord {
  school_id: string;
  student_id: string;
  course_id: string;
  assigned_instructor_id: string | null;
  enrolled_at: string;
  start_date: string | null;
  target_completion_date: string | null;
  agreed_fee: string;
  discount_amount: string;
  completed_lessons: number;
  status: BackendEnrollmentStatus;
}

// --- Bookings ---
export interface BookingReadApi extends TimestampedApiRecord {
  school_id: string;
  student_id: string;
  enrollment_id: string | null;
  instructor_id: string;
  vehicle_id: string | null;
  lesson_number: number | null;
  scheduled_start: string;
  scheduled_end: string;
  pickup_location: string | null;
  is_trial?: boolean;
  counts_toward_course?: boolean;
  is_extra_lesson?: boolean;
  lesson_counted?: boolean;
  late_cancel_charged?: boolean;
  cancelled_at?: string | null;
  preferred_instructor_gender?: string | null;
  extra_invoice_id?: string | null;
  status: BackendBookingStatus;
  cancellation_reason: string | null;
  cancelled_by_id: string | null;
  instructor_notes: string | null;
  student_feedback: string | null;
  rating: number | null;
}

// --- Progress ---
export interface LessonProgressReadApi extends TimestampedApiRecord {
  school_id: string;
  student_id: string;
  enrollment_id: string | null;
  booking_id: string | null;
  instructor_id: string | null;
  skill_area: string;
  score: number;
  status: BackendSkillStatus;
  strengths: string | null;
  areas_to_improve: string | null;
  instructor_remarks: string | null;
  evaluated_at: string;
}

export interface StudentProgressSummaryApi {
  student_id: string;
  total_evaluations: number;
  average_score: number;
  mastered_skills: number;
  competent_skills: number;
  practicing_skills: number;
  not_started_skills: number;
  completed_lessons: number;
  total_enrolled_lessons: number;
  completion_percentage: number;
  evaluations: LessonProgressReadApi[];
}

// --- Licences ---
export interface LicenceApplicationReadApi extends TimestampedApiRecord {
  school_id: string;
  student_id: string;
  licence_type: BackendLicenceType;
  vehicle_class: string;
  application_number: string | null;
  rto_office: string | null;
  application_date: string | null;
  slot_date: string | null;
  test_date: string | null;
  test_result: BackendLicenceTestResult;
  licence_number: string | null;
  issue_date: string | null;
  expiry_date: string | null;
  status: BackendLicenceStatus;
  document_paths: string[] | null;
  notes: string | null;
}

// --- Payments & Invoices ---
export interface InvoiceReadApi extends TimestampedApiRecord {
  school_id: string;
  student_id: string;
  enrollment_id: string | null;
  invoice_number: string;
  subtotal: string;
  discount_amount: string;
  tax_amount: string;
  total_amount: string;
  amount_paid: string;
  balance_due: string;
  due_date: string | null;
  status: BackendInvoiceStatus;
  notes: string | null;
}

export interface PaymentReadApi extends TimestampedApiRecord {
  school_id: string;
  student_id: string;
  invoice_id: string | null;
  receipt_number: string;
  idempotency_key?: string | null;
  amount: string;
  base_amount?: string | null;
  discount_amount?: string | null;
  taxable_amount?: string | null;
  gst_rate?: string | null;
  cgst_amount?: string | null;
  sgst_amount?: string | null;
  igst_amount?: string | null;
  govt_fee?: string | null;
  is_interstate?: boolean | null;
  verification_status?: string;
  currency: string;
  method: BackendPaymentMethod;
  status: BackendPaymentStatus;
  transaction_reference: string | null;
  paid_at: string;
  recorded_by_id: string | null;
  notes: string | null;
}

// --- Notifications ---
export interface NotificationReadApi extends TimestampedApiRecord {
  school_id: string;
  recipient_user_id: string | null;
  student_id: string | null;
  channel: BackendNotificationChannel;
  category: BackendNotificationCategory;
  title: string;
  message: string;
  metadata_json: Record<string, unknown> | null;
  status: BackendNotificationStatus;
  scheduled_for: string | null;
  sent_at: string | null;
  read_at: string | null;
}

// --- Reports ---
export interface DashboardSummaryResponseApi {
  total_students: number;
  active_students: number;
  total_instructors: number;
  active_instructors: number;
  total_vehicles: number;
  active_vehicles: number;
  upcoming_bookings: number;
  completed_bookings_this_month: number;
  total_revenue_collected: string;
  revenue_this_month: string;
  pending_fees_balance: string;
  pending_licence_applications: number;
  expiring_documents_30_days: number;
}

export interface RevenueReportItemApi {
  period: string;
  amount: string;
  payment_count: number;
}

export interface RevenueReportResponseApi {
  start_date: string | null;
  end_date: string | null;
  total_collected: string;
  total_invoiced: string;
  total_outstanding: string;
  by_method: Record<string, string>;
  by_month: RevenueReportItemApi[];
}

export interface InstructorUtilizationItemApi {
  instructor_id: string;
  instructor_name: string;
  total_bookings: number;
  completed_lessons: number;
  cancelled_bookings: number;
  average_rating: number | null;
}

export interface ExpiringItemApi {
  entity_type: string;
  entity_id: string;
  label: string;
  expiry_date: string;
  days_remaining: number;
}

