export type OwnerSectionId =
  | "overview"
  | "students"
  | "admissions"
  | "inquiries"
  | "courses"
  | "instructors"
  | "staff"
  | "vehicles"
  | "schedule"
  | "attendance"
  | "payments"
  | "expenses"
  | "licences"
  | "reports"
  | "settings";

export type StudentStatus =
  | "Active"
  | "Completed"
  | "Pending Admission"
  | "Pending Docs"
  | "Inactive";
export type InquiryStatus =
  | "New"
  | "Assigned"
  | "In Progress"
  | "Responded"
  | "Closed"
  | "Contacted"
  | "Follow-up"
  | "Admission Interested"
  | "Converted"
  | "Lost";
export type CourseCategory = "Two-Wheeler" | "Car Learner" | "Car + Licence" | "Refresher";
export type InstructorStatus = "Available" | "On Shift" | "Off Duty" | "On Leave";
export type VehicleStatus = "Available" | "In Lesson" | "Maintenance";
export type LessonStatus = "Scheduled" | "In Progress" | "Completed" | "Cancelled";
export type AttendanceStatus = "Present" | "Absent" | "Late";
export type PaymentMode = "Cash" | "UPI" | "Card" | "Bank Transfer";
export type PaymentStatus = "Paid" | "Part Paid" | "Pending";
export type LicenceStatus =
  | "Not Applied"
  | "Applied"
  | "Test Scheduled"
  | "Approved"
  | "Rejected";

export type QuickActionKind =
  | "add-student"
  | "add-instructor"
  | "add-vehicle"
  | "schedule-lesson"
  | "record-payment";

export interface DrivingSkills {
  steering: number; // 0-100
  clutchControl: number;
  gearShifting: number;
  parking: number;
  reversing: number;
  hillStarts: number;
  trafficAwareness: number;
  roadSafety: number;
}

export type LoginAccountStatus =
  | "Not Created"
  | "Pending Activation"
  | "Active"
  | "Inactive";

export type StudentAccountStatus =
  | "Login Not Created"
  | "Signup Not Completed"
  | "Verification Pending"
  | "Active Account"
  | "Inactive Account";

export interface StudentRecord {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  courseId: string;
  course: string;
  enrollmentId?: string;
  admissionNumber?: string;
  admissionStatus?: string;
  batchName?: string | null;
  section?: string | null;
  enrolledDate: string; // YYYY-MM-DD
  totalFee: number;
  lessonsDone: number;
  lessonsTotal: number;
  instructorId?: string;
  notes?: string;
  status: StudentStatus;
  accountStatus?: StudentAccountStatus;
  skills: DrivingSkills;
}

export interface InquiryHistoryEntry {
  id: string;
  date: string; // YYYY-MM-DD HH:mm
  note: string;
  status: InquiryStatus;
}

export interface InquiryRecord {
  id: string;
  name: string;
  phone: string;
  email: string;
  courseId: string;
  courseInterest: string;
  source: "Walk-in" | "Phone" | "Website" | "Referral" | "WhatsApp";
  followUpDate: string; // YYYY-MM-DD
  notes: string;
  status: InquiryStatus;
  createdAt: string; // YYYY-MM-DD
  convertedStudentId?: string;
  history: InquiryHistoryEntry[];
}

export interface CourseRecord {
  id: string;
  name: string;
  category: CourseCategory;
  description: string;
  fee: number;
  durationDays: number;
  durationLabel: string;
  totalLessons: number;
  lessonDurationMin: number;
  includes: string;
  status: "Active" | "Inactive";
}

export interface InstructorRecord {
  id: string;
  name: string;
  phone: string;
  email: string;
  shiftStart: string; // HH:mm
  shiftEnd: string; // HH:mm
  workingDays: string[];
  specialty: string;
  isWoman: boolean;
  experienceYears: number;
  rating: number;
  assignedVehicleId: string;
  status: InstructorStatus;
  loginIdentifier?: string;
  accountStatus?: LoginAccountStatus;
}

export interface MaintenanceRecord {
  id: string;
  date: string; // YYYY-MM-DD
  type: "Service" | "Repair" | "Insurance" | "Tyre" | "Fuel" | "Breakdown" | "Fine / Challan" | "Other";
  description: string;
  cost: number;
  odometerKm: number;
  status: "Completed" | "Scheduled";
  reportedBy?: string;
}

export interface VehicleRecord {
  id: string;
  reg: string;
  model: string;
  type: "Car" | "Scooter";
  fuelType: "Petrol" | "CNG" | "Electric";
  year: number;
  odometerKm: number;
  status: VehicleStatus;
  assignedInstructorId: string;
  insuranceExpiry: string; // YYYY-MM-DD
  pucExpiry: string; // YYYY-MM-DD
  fitnessExpiry: string; // YYYY-MM-DD
  nextServiceKm: number;
  nextServiceDate: string; // YYYY-MM-DD
  maintenanceRecords: MaintenanceRecord[];
}

export interface LessonRecord {
  id: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm (24h)
  durationMin: number;
  studentId: string;
  student: string;
  instructorId: string;
  instructor: string;
  vehicleId: string;
  vehicle: string;
  courseId: string;
  course: string;
  pickup: string;
  notes?: string;
  feedback?: string;
  attendanceStatus?: AttendanceStatus;
  countedInProgress?: boolean;
  status: LessonStatus;
}

export interface AttendanceRecord {
  id: string;
  date: string; // YYYY-MM-DD
  lessonId?: string;
  studentId: string;
  student: string;
  instructorId: string;
  instructor: string;
  status: AttendanceStatus;
  feedback: string;
  recordedAt: string;
}

export interface PaymentRecord {
  id: string;
  receipt: string;
  date: string; // YYYY-MM-DD
  studentId: string;
  student: string;
  course: string;
  schoolFee: number;
  govtFee: number;
  gstRate: number;
  gstAmount: number;
  mode: PaymentMode;
  reference?: string;
  notes?: string;
  status: PaymentStatus;
}

export interface LicenceRecord {
  id: string;
  studentId: string;
  student: string;
  licenceType: "LL" | "DL" | "Both";
  applicationNumber: string;
  llNumber: string;
  dlNumber: string;
  applicationDate: string; // YYYY-MM-DD
  llIssuedDate: string; // YYYY-MM-DD or ""
  testDate: string; // YYYY-MM-DD or ""
  testSlot: string;
  testResult?: "Pending" | "Passed" | "Failed";
  dlIssuedDate: string; // YYYY-MM-DD or ""
  expiryDate: string; // YYYY-MM-DD or ""
  status: LicenceStatus;
  notes: string;
}

export type StaffPermission =
  | "students"
  | "inquiries"
  | "bookings"
  | "payments"
  | "attendance"
  | "licences";

export interface StaffRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  roleTitle: string;
  permissions: StaffPermission[];
  status: "Active" | "Inactive";
  joinedDate: string;
  loginIdentifier?: string;
  accountStatus?: LoginAccountStatus;
}

export interface PracticeQuestion {
  id: string;
  category: "Traffic Signs" | "Road Rules" | "Driving Safety";
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface PracticeTestAttempt {
  id: string;
  studentId: string;
  studentName: string;
  category: "All" | "Traffic Signs" | "Road Rules" | "Driving Safety";
  score: number;
  total: number;
  percent: number;
  passed: boolean;
  takenAt: string; // YYYY-MM-DD HH:mm
}

export interface NotificationSettings {
  pendingFees: boolean;
  lessonReminders: boolean;
  licenceExpiry: boolean;
  vehicleMaintenance: boolean;
  inquiryFollowup: boolean;
}

export interface SchoolSettings {
  schoolName: string;
  ownerName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  gstNumber: string;
  logoDataUrl: string;
  workingDays: string[];
  openTime: string; // HH:mm
  closeTime: string; // HH:mm
  gstRate: number;
  extraLessonFee: number;
  lateCancelHours: number;
  llMinTestDays: number;
  llExpiryMonths: number;
  notifications: NotificationSettings;
}

export interface ActivityRecord {
  id: string;
  title: string;
  detail: string;
  timestamp: string;
  kind: "student" | "payment" | "lesson" | "fleet" | "instructor" | "inquiry" | "licence" | "course" | "settings";
}

export interface ActionCenterItem {
  id: string;
  category: "payment" | "lesson" | "maintenance" | "followup" | "licence";
  title: string;
  meta: string;
  ctaLabel: string;
  href?: string;
  quickAction?: QuickActionKind;
  lessonId?: string;
  prefillStudentId?: string;
  priority: "High" | "Medium";
}

export interface MonthlyMetricPoint {
  month: string;
  schoolFees: number; // in thousands (₹k)
  govtFees: number; // in thousands (₹k)
  enrollments: number;
}

export interface ToastItem {
  id: string;
  tone: "success" | "error" | "info";
  title: string;
  message?: string;
}

export interface PersistedOwnerState {
  version: number;
  students: StudentRecord[];
  inquiries: InquiryRecord[];
  courses: CourseRecord[];
  instructors: InstructorRecord[];
  staff: StaffRecord[];
  vehicles: VehicleRecord[];
  lessons: LessonRecord[];
  attendance: AttendanceRecord[];
  payments: PaymentRecord[];
  licences: LicenceRecord[];
  testAttempts: PracticeTestAttempt[];
  activities: ActivityRecord[];
  resolvedActionIds: string[];
  monthlySeries: MonthlyMetricPoint[];
  settings: SchoolSettings;
}
