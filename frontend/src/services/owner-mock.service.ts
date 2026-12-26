import {
  AttendanceRecord,
  CourseRecord,
  DrivingSkills,
  InquiryRecord,
  InstructorRecord,
  LessonRecord,
  LicenceRecord,
  MonthlyMetricPoint,
  PaymentRecord,
  PersistedOwnerState,
  PracticeQuestion,
  PracticeTestAttempt,
  SchoolSettings,
  StaffRecord,
  StudentRecord,
  VehicleRecord,
} from "@/types/owner";

/**
 * CENTRALIZED MOCK DATA & PERSISTENCE LAYER (Single Driving School System)
 * ---------------------------------------------------------------------------
 * Uses browser localStorage for demo persistence across page refreshes.
 * Replace these functions with real backend API calls when ready.
 */

export const STORAGE_KEY = "drivesaarthi_owner_state_v3";
export const STATE_VERSION = 3;

export const WEEK_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export const SKILL_LABELS: Array<{ key: keyof DrivingSkills; label: string }> = [
  { key: "steering", label: "Steering Control" },
  { key: "clutchControl", label: "Clutch Control" },
  { key: "gearShifting", label: "Gear Shifting" },
  { key: "parking", label: "Parking" },
  { key: "reversing", label: "Reversing" },
  { key: "hillStarts", label: "Hill Starts" },
  { key: "trafficAwareness", label: "Traffic Awareness" },
  { key: "roadSafety", label: "Road Safety" },
];

export const DEFAULT_SKILLS: DrivingSkills = {
  steering: 0,
  clutchControl: 0,
  gearShifting: 0,
  parking: 0,
  reversing: 0,
  hillStarts: 0,
  trafficAwareness: 0,
  roadSafety: 0,
};

export const PRACTICE_QUESTIONS: PracticeQuestion[] = [
  {
    id: "PQ-1",
    category: "Traffic Signs",
    question: "What does a triangular sign with a red border generally indicate?",
    options: ["Mandatory instruction", "Warning / Caution", "Information only", "No parking zone"],
    correctIndex: 1,
    explanation: "Triangular signs with red borders are cautionary (warning) signs alerting drivers to hazards ahead.",
  },
  {
    id: "PQ-2",
    category: "Traffic Signs",
    question: "A circular sign with a red border and blue background usually means:",
    options: ["Hospital nearby", "School ahead", "Parking/Stopping restriction", "One-way traffic"],
    correctIndex: 2,
    explanation: "Circular red-bordered signs with blue fill indicate mandatory prohibitions such as No Parking or No Stopping.",
  },
  {
    id: "PQ-3",
    category: "Road Rules",
    question: "After receiving a Learner's Licence (LL), how many minimum days must you hold it before taking the permanent driving test?",
    options: ["7 days", "15 days", "30 days", "90 days"],
    correctIndex: 2,
    explanation: "Under Indian motor vehicle rules, you must hold a valid Learner's Licence for at least 30 days before the driving test.",
  },
  {
    id: "PQ-4",
    category: "Road Rules",
    question: "For how long is a Learner's Licence (LL) valid from its date of issue?",
    options: ["3 months", "6 months", "1 year", "5 years"],
    correctIndex: 1,
    explanation: "A Learner's Licence is valid for 6 months from the issue date.",
  },
  {
    id: "PQ-5",
    category: "Road Rules",
    question: "On a multi-lane road, which lane should generally be used for overtaking?",
    options: ["Leftmost lane", "Right lane", "Emergency shoulder", "Any lane without signalling"],
    correctIndex: 1,
    explanation: "In India (left-hand traffic), overtaking should be done safely from the right side after signalling and checking mirrors.",
  },
  {
    id: "PQ-6",
    category: "Driving Safety",
    question: "When approaching a pedestrian crossing with people waiting to cross, you should:",
    options: ["Speed up to clear quickly", "Honk continuously", "Slow down and stop safely", "Flash headlights and proceed"],
    correctIndex: 2,
    explanation: "Pedestrians always have right of way at zebra crossings; slow down and stop smoothly before the stop line.",
  },
  {
    id: "PQ-7",
    category: "Driving Safety",
    question: "What is the safest technique when starting a manual car on an uphill slope?",
    options: ["Press accelerator fully before releasing handbrake", "Find the clutch biting point while holding handbrake, then release smoothly", "Turn off engine and restart", "Roll back slightly in neutral"],
    correctIndex: 1,
    explanation: "Holding the handbrake until you feel the clutch biting point prevents rolling backward and protects the clutch.",
  },
  {
    id: "PQ-8",
    category: "Driving Safety",
    question: "What should you do when driving in heavy fog or low visibility?",
    options: ["Switch on high beams", "Use low-beam headlights / fog lamps and increase following distance", "Drive on the right lane at normal speed", "Follow the car ahead very closely"],
    correctIndex: 1,
    explanation: "High beams reflect back off fog droplets; low beams and fog lamps with reduced speed keep you safer.",
  },
];

export function isTestDateEligible(
  llIssuedDate: string,
  testDate: string,
  minDays = 30
): { valid: boolean; reason?: string } {
  if (!llIssuedDate || !testDate) return { valid: true };
  const issuedMs = new Date(`${llIssuedDate}T00:00:00`).getTime();
  const testMs = new Date(`${testDate}T00:00:00`).getTime();
  if (Number.isNaN(issuedMs) || Number.isNaN(testMs)) return { valid: true };
  const diffDays = Math.round((testMs - issuedMs) / (1000 * 60 * 60 * 24));
  if (diffDays < minDays) {
    return {
      valid: false,
      reason: `Driving test must be at least ${minDays} days after LL issue (${addDaysISO(llIssuedDate, minDays)} or later).`,
    };
  }
  const expiryISO = addMonthsISO(llIssuedDate, 6);
  if (testDate > expiryISO) {
    return {
      valid: false,
      reason: `Driving test date is past LL expiry (${expiryISO}).`,
    };
  }
  return { valid: true };
}

export function getOffsetDateISO(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getTodayISO(): string {
  return getOffsetDateISO(0);
}

export function getTomorrowISO(): string {
  return getOffsetDateISO(1);
}

export function addDaysISO(dateISO: string, days: number): string {
  if (!dateISO) return "";
  const d = new Date(`${dateISO}T00:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  d.setDate(d.getDate() + days);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function addMonthsISO(dateISO: string, months: number): string {
  if (!dateISO) return "";
  const d = new Date(`${dateISO}T00:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  d.setMonth(d.getMonth() + months);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function daysUntil(dateISO: string): number {
  if (!dateISO) return 9999;
  const target = new Date(`${dateISO}T00:00:00`).getTime();
  const today = new Date(`${getTodayISO()}T00:00:00`).getTime();
  return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

export function formatTime12h(time24: string): string {
  if (!time24 || !time24.includes(":")) return time24;
  const [hStr, mStr] = time24.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return time24;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function timeToMinutes(time24: string): number {
  const [h, m] = time24.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function formatDateShort(dateISO: string): string {
  if (!dateISO) return "—";
  const d = new Date(`${dateISO}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateISO;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatShiftLabel(start: string, end: string): string {
  return `${formatTime12h(start)} – ${formatTime12h(end)}`;
}

export function formatINR(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

export function getSkillAverage(skills: DrivingSkills): number {
  const vals = Object.values(skills);
  return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
}

/**
 * Checks whether a proposed lesson conflicts with working hours, vehicle
 * maintenance, instructor availability, or any overlapping lesson.
 */
export interface ConflictCheckResult {
  hasConflict: boolean;
  reason: string | null;
  busyInstructorIds: string[];
  busyVehicleIds: string[];
}

export function checkLessonConflict(params: {
  date: string;
  startTime: string;
  durationMin: number;
  instructorId: string;
  vehicleId: string;
  excludeLessonId?: string;
  lessons: LessonRecord[];
  instructors: InstructorRecord[];
  vehicles: VehicleRecord[];
  settings: SchoolSettings;
}): ConflictCheckResult {
  const {
    date,
    startTime,
    durationMin,
    instructorId,
    vehicleId,
    excludeLessonId,
    lessons,
    instructors,
    vehicles,
    settings,
  } = params;

  const startMin = timeToMinutes(startTime);
  const endMin = startMin + durationMin;

  const busyInstructorIds = new Set<string>();
  const busyVehicleIds = new Set<string>();

  for (const lesson of lessons) {
    if (lesson.id === excludeLessonId) continue;
    if (lesson.status === "Cancelled") continue;
    if (lesson.date !== date) continue;
    const lStart = timeToMinutes(lesson.startTime);
    const lEnd = lStart + lesson.durationMin;
    const overlaps = startMin < lEnd && endMin > lStart;
    if (overlaps) {
      busyInstructorIds.add(lesson.instructorId);
      busyVehicleIds.add(lesson.vehicleId);
    }
  }

  const openMin = timeToMinutes(settings.openTime);
  const closeMin = timeToMinutes(settings.closeTime);
  if (startMin < openMin || endMin > closeMin) {
    return {
      hasConflict: true,
      reason: `Lessons must be within school hours (${formatTime12h(settings.openTime)} – ${formatTime12h(settings.closeTime)}).`,
      busyInstructorIds: Array.from(busyInstructorIds),
      busyVehicleIds: Array.from(busyVehicleIds),
    };
  }

  const instructor = instructors.find((i) => i.id === instructorId);
  if (instructor) {
    if (instructor.status === "On Leave" || instructor.status === "Off Duty") {
      return {
        hasConflict: true,
        reason: `${instructor.name} is currently marked ${instructor.status}.`,
        busyInstructorIds: Array.from(busyInstructorIds),
        busyVehicleIds: Array.from(busyVehicleIds),
      };
    }
    const shiftStart = timeToMinutes(instructor.shiftStart);
    const shiftEnd = timeToMinutes(instructor.shiftEnd);
    if (startMin < shiftStart || endMin > shiftEnd) {
      return {
        hasConflict: true,
        reason: `Outside ${instructor.name}'s shift (${formatShiftLabel(instructor.shiftStart, instructor.shiftEnd)}).`,
        busyInstructorIds: Array.from(busyInstructorIds),
        busyVehicleIds: Array.from(busyVehicleIds),
      };
    }
  }

  const vehicle = vehicles.find((v) => v.id === vehicleId);
  if (vehicle && vehicle.status === "Maintenance") {
    return {
      hasConflict: true,
      reason: `${vehicle.reg} (${vehicle.model}) is in Maintenance and cannot be booked.`,
      busyInstructorIds: Array.from(busyInstructorIds),
      busyVehicleIds: Array.from(busyVehicleIds),
    };
  }

  if (busyInstructorIds.has(instructorId)) {
    return {
      hasConflict: true,
      reason: `${instructor?.name ?? "Selected instructor"} already has an overlapping lesson at this time.`,
      busyInstructorIds: Array.from(busyInstructorIds),
      busyVehicleIds: Array.from(busyVehicleIds),
    };
  }

  if (busyVehicleIds.has(vehicleId)) {
    return {
      hasConflict: true,
      reason: `${vehicle?.reg ?? "Selected vehicle"} is already booked for another lesson at this time.`,
      busyInstructorIds: Array.from(busyInstructorIds),
      busyVehicleIds: Array.from(busyVehicleIds),
    };
  }

  return {
    hasConflict: false,
    reason: null,
    busyInstructorIds: Array.from(busyInstructorIds),
    busyVehicleIds: Array.from(busyVehicleIds),
  };
}

export function exportToCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): void {
  const escape = (val: string | number | boolean | null | undefined) => {
    const s = String(val ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.map(escape).join(","), ...rows.map((r) => r.map(escape).join(","))].join(
    "\n"
  );
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const INITIAL_SETTINGS: SchoolSettings = {
  schoolName: "FirstGear Driving School",
  ownerName: "Rajesh Deshmukh",
  email: "owner@firstgear.in",
  phone: "9822000001",
  address: "14, Prabhat Road, Near Deccan Gymkhana",
  city: "Pune, Maharashtra",
  gstNumber: "27AABCF1234K1Z5",
  logoDataUrl: "",
  workingDays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  openTime: "06:00",
  closeTime: "20:00",
  gstRate: 18,
  extraLessonFee: 450,
  lateCancelHours: 3,
  llMinTestDays: 30,
  llExpiryMonths: 6,
  notifications: {
    pendingFees: true,
    lessonReminders: true,
    licenceExpiry: true,
    vehicleMaintenance: true,
    inquiryFollowup: true,
  },
};

export const INITIAL_MONTHLY_SERIES: MonthlyMetricPoint[] = [
  { month: "Jan", schoolFees: 295, govtFees: 42, enrollments: 68 },
  { month: "Feb", schoolFees: 318, govtFees: 46, enrollments: 74 },
  { month: "Mar", schoolFees: 340, govtFees: 51, enrollments: 81 },
  { month: "Apr", schoolFees: 325, govtFees: 44, enrollments: 76 },
  { month: "May", schoolFees: 362, govtFees: 54, enrollments: 89 },
  { month: "Jun", schoolFees: 350, govtFees: 49, enrollments: 84 },
  { month: "Jul", schoolFees: 378, govtFees: 52, enrollments: 93 },
  { month: "Aug", schoolFees: 396, govtFees: 58, enrollments: 102 },
  { month: "Sep", schoolFees: 418, govtFees: 61, enrollments: 112 },
  { month: "Oct", schoolFees: 405, govtFees: 55, enrollments: 105 },
  { month: "Nov", schoolFees: 454, govtFees: 63, enrollments: 118 },
  { month: "Dec", schoolFees: 482, govtFees: 68, enrollments: 124 },
];

export const INITIAL_COURSES: CourseRecord[] = [
  {
    id: "CRS-1",
    name: "Two-Wheeler",
    category: "Two-Wheeler",
    description: "Complete scooter & balance mastery with road signs awareness.",
    fee: 3500,
    durationDays: 14,
    durationLabel: "10 lessons × 30 min",
    totalLessons: 10,
    lessonDurationMin: 30,
    includes: "Road signs class, track & figure-8 practice",
    status: "Active",
  },
  {
    id: "CRS-2",
    name: "Car Learner",
    category: "Car Learner",
    description: "Foundational dual-control car training for confident city driving.",
    fee: 7500,
    durationDays: 28,
    durationLabel: "20 lessons × 45 min",
    totalLessons: 20,
    lessonDurationMin: 45,
    includes: "Home pick-up, theory class, 4 simulator sessions",
    status: "Active",
  },
  {
    id: "CRS-3",
    name: "Car + Licence",
    category: "Car + Licence",
    description: "End-to-end driving course with complete RTO licence assistance.",
    fee: 10500,
    durationDays: 35,
    durationLabel: "20 lessons × 45 min",
    totalLessons: 20,
    lessonDurationMin: 45,
    includes: "Car Learner + forms, RTO booking, test-day school car",
    status: "Active",
  },
  {
    id: "CRS-4",
    name: "Refresher",
    category: "Refresher",
    description: "Flexible confidence-building sessions for existing licence holders.",
    fee: 700,
    durationDays: 7,
    durationLabel: "1-hour flexible lessons",
    totalLessons: 5,
    lessonDurationMin: 60,
    includes: "Highway, parking, and peak-hour traffic coaching",
    status: "Active",
  },
];

export function createInitialSeedState(): PersistedOwnerState {
  const today = getTodayISO();
  const tomorrow = getTomorrowISO();

  const instructors: InstructorRecord[] = [
    {
      id: "INS-1",
      name: "Anjali Patil",
      phone: "9822000003",
      email: "anjali.patil@firstgear.in",
      shiftStart: "06:00",
      shiftEnd: "14:00",
      workingDays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
      specialty: "Car (Dual-Control)",
      isWoman: true,
      experienceYears: 7,
      rating: 4.9,
      assignedVehicleId: "VH-1",
      status: "On Shift",
    },
    {
      id: "INS-2",
      name: "Sagar Pawar",
      phone: "9822000012",
      email: "sagar.pawar@firstgear.in",
      shiftStart: "06:00",
      shiftEnd: "14:00",
      workingDays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
      specialty: "Car Learner",
      isWoman: false,
      experienceYears: 5,
      rating: 4.7,
      assignedVehicleId: "VH-2",
      status: "On Shift",
    },
    {
      id: "INS-3",
      name: "Neha Jadhav",
      phone: "9822000015",
      email: "neha.jadhav@firstgear.in",
      shiftStart: "08:00",
      shiftEnd: "16:00",
      workingDays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
      specialty: "Two-Wheeler",
      isWoman: true,
      experienceYears: 4,
      rating: 4.8,
      assignedVehicleId: "VH-5",
      status: "On Shift",
    },
    {
      id: "INS-4",
      name: "Rahul More",
      phone: "9822000019",
      email: "rahul.more@firstgear.in",
      shiftStart: "12:00",
      shiftEnd: "20:00",
      workingDays: ["Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
      specialty: "Car & Refresher",
      isWoman: false,
      experienceYears: 6,
      rating: 4.6,
      assignedVehicleId: "VH-4",
      status: "Available",
    },
  ];

  const vehicles: VehicleRecord[] = [
    {
      id: "VH-1",
      reg: "MH-12-FG-04",
      model: "Maruti Swift",
      type: "Car",
      fuelType: "Petrol",
      year: 2024,
      odometerKm: 22600,
      status: "Available",
      assignedInstructorId: "INS-1",
      insuranceExpiry: addDaysISO(today, 220),
      pucExpiry: addDaysISO(today, 95),
      fitnessExpiry: addDaysISO(today, 480),
      nextServiceKm: 25000,
      nextServiceDate: addDaysISO(today, 45),
      maintenanceRecords: [
        {
          id: "MNT-1",
          date: addDaysISO(today, -60),
          type: "Service",
          description: "Regular 20k km service, oil & filter change",
          cost: 4200,
          odometerKm: 20100,
          status: "Completed",
        },
      ],
    },
    {
      id: "VH-2",
      reg: "MH-12-FG-07",
      model: "Hyundai i10 Nios",
      type: "Car",
      fuelType: "CNG",
      year: 2023,
      odometerKm: 33900,
      status: "In Lesson",
      assignedInstructorId: "INS-2",
      insuranceExpiry: addDaysISO(today, 18),
      pucExpiry: addDaysISO(today, 62),
      fitnessExpiry: addDaysISO(today, 340),
      nextServiceKm: 35000,
      nextServiceDate: addDaysISO(today, 22),
      maintenanceRecords: [
        {
          id: "MNT-2",
          date: addDaysISO(today, -32),
          type: "Fuel",
          description: "Monthly CNG top-up batch",
          cost: 3800,
          odometerKm: 32500,
          status: "Completed",
        },
      ],
    },
    {
      id: "VH-3",
      reg: "MH-12-FG-08",
      model: "Maruti Dzire",
      type: "Car",
      fuelType: "Petrol",
      year: 2022,
      odometerKm: 41800,
      status: "Maintenance",
      assignedInstructorId: "",
      insuranceExpiry: addDaysISO(today, 82),
      pucExpiry: addDaysISO(today, 12),
      fitnessExpiry: addDaysISO(today, 180),
      nextServiceKm: 42000,
      nextServiceDate: addDaysISO(today, 3),
      maintenanceRecords: [
        {
          id: "MNT-3",
          date: today,
          type: "Repair",
          description: "Clutch plate adjustment & brake pad inspection",
          cost: 6500,
          odometerKm: 41800,
          status: "Scheduled",
        },
      ],
    },
    {
      id: "VH-4",
      reg: "MH-12-FG-11",
      model: "Maruti Baleno",
      type: "Car",
      fuelType: "Petrol",
      year: 2025,
      odometerKm: 11800,
      status: "Available",
      assignedInstructorId: "INS-4",
      insuranceExpiry: addDaysISO(today, 290),
      pucExpiry: addDaysISO(today, 140),
      fitnessExpiry: addDaysISO(today, 620),
      nextServiceKm: 15000,
      nextServiceDate: addDaysISO(today, 70),
      maintenanceRecords: [],
    },
    {
      id: "VH-5",
      reg: "MH-12-SC-02",
      model: "Honda Activa 6G",
      type: "Scooter",
      fuelType: "Petrol",
      year: 2024,
      odometerKm: 9200,
      status: "In Lesson",
      assignedInstructorId: "INS-3",
      insuranceExpiry: addDaysISO(today, 240),
      pucExpiry: addDaysISO(today, 88),
      fitnessExpiry: addDaysISO(today, 510),
      nextServiceKm: 10000,
      nextServiceDate: addDaysISO(today, 16),
      maintenanceRecords: [
        {
          id: "MNT-4",
          date: addDaysISO(today, -45),
          type: "Tyre",
          description: "Rear tyre replacement",
          cost: 1650,
          odometerKm: 8400,
          status: "Completed",
        },
      ],
    },
    {
      id: "VH-6",
      reg: "MH-12-SC-05",
      model: "TVS Jupiter",
      type: "Scooter",
      fuelType: "Petrol",
      year: 2023,
      odometerKm: 14350,
      status: "Available",
      assignedInstructorId: "",
      insuranceExpiry: addDaysISO(today, 195),
      pucExpiry: addDaysISO(today, 52),
      fitnessExpiry: addDaysISO(today, 300),
      nextServiceKm: 16000,
      nextServiceDate: addDaysISO(today, 40),
      maintenanceRecords: [],
    },
  ];

  const students: StudentRecord[] = [
    {
      id: "ST-241",
      name: "Aarav Joshi",
      phone: "9822000004",
      email: "aarav.joshi@example.com",
      address: "Kothrud Depot, Pune",
      courseId: "CRS-3",
      course: "Car + Licence",
      enrolledDate: addDaysISO(today, -21),
      totalFee: 10500,
      lessonsDone: 12,
      lessonsTotal: 20,
      instructorId: "INS-1",
      notes: "Comfortable with city driving, needs parallel parking practice.",
      status: "Active",
      skills: { steering: 82, clutchControl: 78, gearShifting: 76, parking: 65, reversing: 68, hillStarts: 70, trafficAwareness: 80, roadSafety: 84 },
    },
    {
      id: "ST-242",
      name: "Priya Nair",
      phone: "9822112233",
      email: "priya.nair@example.com",
      address: "FC Road, Shivajinagar, Pune",
      courseId: "CRS-2",
      course: "Car Learner",
      enrolledDate: addDaysISO(today, -18),
      totalFee: 7500,
      lessonsDone: 8,
      lessonsTotal: 20,
      instructorId: "INS-2",
      notes: "Requests home pick-up near FC Road gate.",
      status: "Active",
      skills: { steering: 68, clutchControl: 55, gearShifting: 50, parking: 45, reversing: 40, hillStarts: 35, trafficAwareness: 62, roadSafety: 66 },
    },
    {
      id: "ST-243",
      name: "Siddharth Rao",
      phone: "9822334455",
      email: "siddharth.rao@example.com",
      address: "Aundh Gaon, Pune",
      courseId: "CRS-1",
      course: "Two-Wheeler",
      enrolledDate: addDaysISO(today, -15),
      totalFee: 3500,
      lessonsDone: 6,
      lessonsTotal: 10,
      instructorId: "INS-3",
      notes: "Figure-8 balance improving quickly.",
      status: "Active",
      skills: { steering: 78, clutchControl: 80, gearShifting: 75, parking: 70, reversing: 65, hillStarts: 60, trafficAwareness: 75, roadSafety: 80 },
    },
    {
      id: "ST-244",
      name: "Kavita Mane",
      phone: "9822556677",
      email: "kavita.mane@example.com",
      address: "Deccan Gymkhana, Pune",
      courseId: "CRS-4",
      course: "Refresher",
      enrolledDate: addDaysISO(today, -12),
      totalFee: 3500,
      lessonsDone: 2,
      lessonsTotal: 5,
      instructorId: "INS-1",
      notes: "Prefers woman instructor for highway sessions.",
      status: "Active",
      skills: { steering: 85, clutchControl: 82, gearShifting: 80, parking: 75, reversing: 72, hillStarts: 68, trafficAwareness: 79, roadSafety: 85 },
    },
    {
      id: "ST-245",
      name: "Omkar Deshpande",
      phone: "9822667788",
      email: "omkar.d@example.com",
      address: "Baner Road, Pune",
      courseId: "CRS-3",
      course: "Car + Licence",
      enrolledDate: addDaysISO(today, -40),
      totalFee: 10500,
      lessonsDone: 16,
      lessonsTotal: 20,
      instructorId: "INS-4",
      notes: "Test ready; mock RTO run scheduled today.",
      status: "Active",
      skills: { steering: 92, clutchControl: 90, gearShifting: 88, parking: 88, reversing: 85, hillStarts: 86, trafficAwareness: 91, roadSafety: 93 },
    },
    {
      id: "ST-246",
      name: "Rohan Kulkarni",
      phone: "9822778899",
      email: "rohan.k@example.com",
      address: "Model Colony, Pune",
      courseId: "CRS-3",
      course: "Car + Licence",
      enrolledDate: addDaysISO(today, -2),
      totalFee: 10500,
      lessonsDone: 1,
      lessonsTotal: 20,
      instructorId: "INS-2",
      notes: "Aadhaar copy pending submission.",
      status: "Pending Docs",
      skills: { steering: 30, clutchControl: 20, gearShifting: 15, parking: 15, reversing: 10, hillStarts: 10, trafficAwareness: 25, roadSafety: 35 },
    },
    {
      id: "ST-247",
      name: "Snehal Bapat",
      phone: "9822889900",
      email: "snehal.bapat@example.com",
      address: "Erandwane, Pune",
      courseId: "CRS-1",
      course: "Two-Wheeler",
      enrolledDate: addDaysISO(today, -35),
      totalFee: 3500,
      lessonsDone: 10,
      lessonsTotal: 10,
      instructorId: "INS-3",
      notes: "Completed all sessions and passed DL test.",
      status: "Completed",
      skills: { steering: 94, clutchControl: 92, gearShifting: 90, parking: 90, reversing: 88, hillStarts: 84, trafficAwareness: 92, roadSafety: 95 },
    },
    {
      id: "ST-248",
      name: "Tanvi Joshi",
      phone: "9822990011",
      email: "tanvi.joshi@example.com",
      address: "Viman Nagar, Pune",
      courseId: "CRS-1",
      course: "Two-Wheeler",
      enrolledDate: addDaysISO(today, -3),
      totalFee: 3500,
      lessonsDone: 2,
      lessonsTotal: 10,
      instructorId: "INS-3",
      notes: "Evening slots preferred on weekdays.",
      status: "Active",
      skills: { steering: 48, clutchControl: 40, gearShifting: 35, parking: 30, reversing: 25, hillStarts: 20, trafficAwareness: 45, roadSafety: 50 },
    },
    {
      id: "ST-249",
      name: "Nikhil Sawant",
      phone: "9822443322",
      email: "nikhil.sawant@example.com",
      address: "Wakad, Pune",
      courseId: "CRS-2",
      course: "Car Learner",
      enrolledDate: addDaysISO(today, -9),
      totalFee: 7500,
      lessonsDone: 5,
      lessonsTotal: 20,
      instructorId: "INS-4",
      notes: "Working on clutch release smoothness.",
      status: "Active",
      skills: { steering: 56, clutchControl: 42, gearShifting: 38, parking: 35, reversing: 30, hillStarts: 28, trafficAwareness: 52, roadSafety: 55 },
    },
  ];

  const inquiries: InquiryRecord[] = [
    {
      id: "INQ-1",
      name: "Aditya Kulkarni",
      phone: "9850011223",
      email: "aditya.k@example.com",
      courseId: "CRS-3",
      courseInterest: "Car + Licence",
      source: "Walk-in",
      followUpDate: today,
      notes: "Interested in 7 AM batch starting next Monday.",
      status: "New",
      createdAt: addDaysISO(today, -1),
      history: [
        { id: "IH-1", date: addDaysISO(today, -1), note: "Walked in at Deccan desk, shared fee brochure.", status: "New" },
      ],
    },
    {
      id: "INQ-2",
      name: "Meera Sawant",
      phone: "9850044556",
      email: "meera.s@example.com",
      courseId: "CRS-2",
      courseInterest: "Car Learner",
      source: "Phone",
      followUpDate: tomorrow,
      notes: "Requested woman instructor and home pick-up.",
      status: "Follow-up",
      createdAt: addDaysISO(today, -3),
      history: [
        { id: "IH-2", date: addDaysISO(today, -3), note: "Initial call inquiry for Car Learner.", status: "New" },
        { id: "IH-3", date: addDaysISO(today, -1), note: "Matched with Anjali Patil morning slot; confirm trial.", status: "Follow-up" },
      ],
    },
    {
      id: "INQ-3",
      name: "Harshvardhan Patil",
      phone: "9850077889",
      email: "harsh.patil@example.com",
      courseId: "CRS-4",
      courseInterest: "Refresher",
      source: "Referral",
      followUpDate: addDaysISO(today, 2),
      notes: "Referred by Omkar Deshpande.",
      status: "Contacted",
      createdAt: addDaysISO(today, -2),
      history: [
        { id: "IH-4", date: addDaysISO(today, -2), note: "Shared refresher package pricing on WhatsApp.", status: "Contacted" },
      ],
    },
    {
      id: "INQ-4",
      name: "Snehal Bapat",
      phone: "9822889900",
      email: "snehal.bapat@example.com",
      courseId: "CRS-1",
      courseInterest: "Two-Wheeler",
      source: "Walk-in",
      followUpDate: addDaysISO(today, -35),
      notes: "Converted directly into Two-Wheeler batch.",
      status: "Converted",
      createdAt: addDaysISO(today, -37),
      convertedStudentId: "ST-247",
      history: [
        { id: "IH-5", date: addDaysISO(today, -35), note: "Enrolled as ST-247.", status: "Converted" },
      ],
    },
    {
      id: "INQ-5",
      name: "Vikram Shinde",
      phone: "9850099887",
      email: "vikram.shinde@example.com",
      courseId: "CRS-2",
      courseInterest: "Car Learner",
      source: "Website",
      followUpDate: addDaysISO(today, -10),
      notes: "Relocated to Mumbai for work.",
      status: "Lost",
      createdAt: addDaysISO(today, -14),
      history: [
        { id: "IH-6", date: addDaysISO(today, -10), note: "Marked lost after follow-up call.", status: "Lost" },
      ],
    },
  ];

  const lessons: LessonRecord[] = [
    {
      id: "LS-101",
      date: today,
      startTime: "07:00",
      durationMin: 45,
      studentId: "ST-241",
      student: "Aarav Joshi",
      instructorId: "INS-1",
      instructor: "Anjali Patil",
      vehicleId: "VH-1",
      vehicle: "MH-12-FG-04",
      courseId: "CRS-3",
      course: "Car + Licence",
      pickup: "Kothrud Depot",
      notes: "Reverse parking & gear transitions",
      feedback: "Smooth steering; practice steeper slope starts next session.",
      attendanceStatus: "Present",
      countedInProgress: true,
      status: "Completed",
    },
    {
      id: "LS-102",
      date: today,
      startTime: "08:00",
      durationMin: 45,
      studentId: "ST-242",
      student: "Priya Nair",
      instructorId: "INS-2",
      instructor: "Sagar Pawar",
      vehicleId: "VH-2",
      vehicle: "MH-12-FG-07",
      courseId: "CRS-2",
      course: "Car Learner",
      pickup: "FC Road Gate",
      notes: "Clutch control in traffic",
      status: "In Progress",
    },
    {
      id: "LS-103",
      date: today,
      startTime: "09:15",
      durationMin: 30,
      studentId: "ST-243",
      student: "Siddharth Rao",
      instructorId: "INS-3",
      instructor: "Neha Jadhav",
      vehicleId: "VH-5",
      vehicle: "MH-12-SC-02",
      courseId: "CRS-1",
      course: "Two-Wheeler",
      pickup: "School Ground",
      notes: "Figure-8 track practice",
      status: "Scheduled",
    },
    {
      id: "LS-104",
      date: today,
      startTime: "10:30",
      durationMin: 60,
      studentId: "ST-244",
      student: "Kavita Mane",
      instructorId: "INS-1",
      instructor: "Anjali Patil",
      vehicleId: "VH-1",
      vehicle: "MH-12-FG-04",
      courseId: "CRS-4",
      course: "Refresher",
      pickup: "Deccan Gymkhana",
      notes: "Highway lane changes",
      status: "Scheduled",
    },
    {
      id: "LS-105",
      date: today,
      startTime: "16:00",
      durationMin: 45,
      studentId: "ST-245",
      student: "Omkar Deshpande",
      instructorId: "INS-4",
      instructor: "Rahul More",
      vehicleId: "VH-4",
      vehicle: "MH-12-FG-11",
      courseId: "CRS-3",
      course: "Car + Licence",
      pickup: "Baner Road",
      notes: "Mock RTO test run",
      status: "Scheduled",
    },
    {
      id: "LS-106",
      date: tomorrow,
      startTime: "08:30",
      durationMin: 30,
      studentId: "ST-248",
      student: "Tanvi Joshi",
      instructorId: "INS-3",
      instructor: "Neha Jadhav",
      vehicleId: "VH-6",
      vehicle: "MH-12-SC-05",
      courseId: "CRS-1",
      course: "Two-Wheeler",
      pickup: "School Ground",
      notes: "Road signs recap",
      status: "Scheduled",
    },
    {
      id: "LS-107",
      date: addDaysISO(today, 2),
      startTime: "14:00",
      durationMin: 45,
      studentId: "ST-249",
      student: "Nikhil Sawant",
      instructorId: "INS-4",
      instructor: "Rahul More",
      vehicleId: "VH-4",
      vehicle: "MH-12-FG-11",
      courseId: "CRS-2",
      course: "Car Learner",
      pickup: "Wakad Chowk",
      notes: "Parallel parking basics",
      status: "Scheduled",
    },
  ];

  const attendance: AttendanceRecord[] = [
    {
      id: "ATT-1",
      date: today,
      lessonId: "LS-101",
      studentId: "ST-241",
      student: "Aarav Joshi",
      instructorId: "INS-1",
      instructor: "Anjali Patil",
      status: "Present",
      feedback: "Smooth steering; practice steeper slope starts next session.",
      recordedAt: `${today} 07:50`,
    },
    {
      id: "ATT-2",
      date: addDaysISO(today, -1),
      studentId: "ST-242",
      student: "Priya Nair",
      instructorId: "INS-2",
      instructor: "Sagar Pawar",
      status: "Late",
      feedback: "Arrived 10 mins late due to rain. Completed clutch drill.",
      recordedAt: `${addDaysISO(today, -1)} 08:55`,
    },
    {
      id: "ATT-3",
      date: addDaysISO(today, -2),
      studentId: "ST-246",
      student: "Rohan Kulkarni",
      instructorId: "INS-2",
      instructor: "Sagar Pawar",
      status: "Absent",
      feedback: "Informed 1 hour before slot — marked absent per policy.",
      recordedAt: `${addDaysISO(today, -2)} 10:15`,
    },
  ];

  const payments: PaymentRecord[] = [
    {
      id: "PAY-1",
      receipt: "RCP-441",
      date: today,
      studentId: "ST-241",
      student: "Aarav Joshi",
      course: "Car + Licence",
      schoolFee: 10500,
      govtFee: 1500,
      gstRate: 18,
      gstAmount: 1890,
      mode: "UPI",
      reference: "UPI/634912883",
      notes: "Full payment received",
      status: "Paid",
    },
    {
      id: "PAY-2",
      receipt: "RCP-442",
      date: addDaysISO(today, -1),
      studentId: "ST-242",
      student: "Priya Nair",
      course: "Car Learner",
      schoolFee: 5000,
      govtFee: 0,
      gstRate: 18,
      gstAmount: 900,
      mode: "Card",
      reference: "POS-9921",
      notes: "First installment",
      status: "Part Paid",
    },
    {
      id: "PAY-3",
      receipt: "RCP-443",
      date: addDaysISO(today, -2),
      studentId: "ST-246",
      student: "Rohan Kulkarni",
      course: "Car + Licence",
      schoolFee: 5000,
      govtFee: 1500,
      gstRate: 18,
      gstAmount: 900,
      mode: "Cash",
      notes: "Booking advance + RTO fee",
      status: "Part Paid",
    },
    {
      id: "PAY-4",
      receipt: "RCP-444",
      date: addDaysISO(today, -3),
      studentId: "ST-243",
      student: "Siddharth Rao",
      course: "Two-Wheeler",
      schoolFee: 3500,
      govtFee: 500,
      gstRate: 18,
      gstAmount: 630,
      mode: "UPI",
      reference: "UPI/634801122",
      status: "Paid",
    },
    {
      id: "PAY-5",
      receipt: "RCP-445",
      date: addDaysISO(today, -4),
      studentId: "ST-245",
      student: "Omkar Deshpande",
      course: "Car + Licence",
      schoolFee: 10500,
      govtFee: 1500,
      gstRate: 18,
      gstAmount: 1890,
      mode: "Bank Transfer",
      reference: "NEFT-8812039",
      status: "Paid",
    },
    {
      id: "PAY-6",
      receipt: "RCP-446",
      date: addDaysISO(today, -12),
      studentId: "ST-244",
      student: "Kavita Mane",
      course: "Refresher",
      schoolFee: 2800,
      govtFee: 0,
      gstRate: 18,
      gstAmount: 504,
      mode: "UPI",
      status: "Part Paid",
    },
    {
      id: "PAY-7",
      receipt: "RCP-447",
      date: addDaysISO(today, -35),
      studentId: "ST-247",
      student: "Snehal Bapat",
      course: "Two-Wheeler",
      schoolFee: 3500,
      govtFee: 500,
      gstRate: 18,
      gstAmount: 630,
      mode: "Cash",
      status: "Paid",
    },
    {
      id: "PAY-8",
      receipt: "RCP-448",
      date: addDaysISO(today, -3),
      studentId: "ST-248",
      student: "Tanvi Joshi",
      course: "Two-Wheeler",
      schoolFee: 2000,
      govtFee: 0,
      gstRate: 18,
      gstAmount: 360,
      mode: "UPI",
      status: "Part Paid",
    },
    {
      id: "PAY-9",
      receipt: "RCP-449",
      date: addDaysISO(today, -9),
      studentId: "ST-249",
      student: "Nikhil Sawant",
      course: "Car Learner",
      schoolFee: 4500,
      govtFee: 0,
      gstRate: 18,
      gstAmount: 810,
      mode: "Card",
      status: "Part Paid",
    },
  ];

  const licences: LicenceRecord[] = [
    {
      id: "LIC-1",
      studentId: "ST-245",
      student: "Omkar Deshpande",
      licenceType: "Both",
      applicationNumber: "APP-MH12-88412",
      llNumber: "MH12-2026-00412",
      dlNumber: "",
      applicationDate: addDaysISO(today, -45),
      llIssuedDate: addDaysISO(today, -41),
      testDate: addDaysISO(today, 5),
      testSlot: "10:30 AM",
      dlIssuedDate: "",
      expiryDate: addMonthsISO(addDaysISO(today, -41), 6),
      status: "Test Scheduled",
      notes: "Book MH-12-FG-11 for test day.",
    },
    {
      id: "LIC-2",
      studentId: "ST-241",
      student: "Aarav Joshi",
      licenceType: "LL",
      applicationNumber: "APP-MH12-88589",
      llNumber: "MH12-2026-00589",
      dlNumber: "",
      applicationDate: addDaysISO(today, -24),
      llIssuedDate: addDaysISO(today, -21),
      testDate: addDaysISO(today, 12),
      testSlot: "09:00 AM",
      dlIssuedDate: "",
      expiryDate: addMonthsISO(addDaysISO(today, -21), 6),
      status: "Applied",
      notes: "Eligible for DL test after 30 days from LL issue.",
    },
    {
      id: "LIC-3",
      studentId: "ST-247",
      student: "Snehal Bapat",
      licenceType: "DL",
      applicationNumber: "APP-MH12-88210",
      llNumber: "MH12-2026-00210",
      dlNumber: "MH12-20260004812",
      applicationDate: addDaysISO(today, -75),
      llIssuedDate: addDaysISO(today, -70),
      testDate: addDaysISO(today, -32),
      testSlot: "11:00 AM",
      dlIssuedDate: addDaysISO(today, -28),
      expiryDate: addDaysISO(today, 22),
      status: "Approved",
      notes: "LL expired renewal reminder sample — DL issued cleanly.",
    },
    {
      id: "LIC-4",
      studentId: "ST-246",
      student: "Rohan Kulkarni",
      licenceType: "LL",
      applicationNumber: "APP-MH12-88901",
      llNumber: "",
      dlNumber: "",
      applicationDate: today,
      llIssuedDate: "",
      testDate: "",
      testSlot: "",
      dlIssuedDate: "",
      expiryDate: "",
      status: "Not Applied",
      notes: "Waiting for Aadhaar address proof.",
    },
  ];

  const staff: StaffRecord[] = [
    {
      id: "STF-1",
      name: "Sneha Kulkarni",
      email: "staff@firstgear.in",
      phone: "9822000002",
      roleTitle: "Front Desk Manager",
      permissions: ["students", "inquiries", "bookings", "payments", "attendance", "licences"],
      status: "Active",
      joinedDate: addDaysISO(today, -180),
    },
    {
      id: "STF-2",
      name: "Prasad Gokhale",
      email: "prasad.g@firstgear.in",
      phone: "9822000021",
      roleTitle: "Booking Coordinator",
      permissions: ["students", "inquiries", "bookings", "attendance"],
      status: "Active",
      joinedDate: addDaysISO(today, -90),
    },
  ];

  const testAttempts: PracticeTestAttempt[] = [
    {
      id: "PTA-1",
      studentId: "ST-241",
      studentName: "Aarav Joshi",
      category: "All",
      score: 7,
      total: 8,
      percent: 88,
      passed: true,
      takenAt: `${addDaysISO(today, -2)} 18:10`,
    },
  ];

  return {
    version: STATE_VERSION,
    students,
    inquiries,
    courses: INITIAL_COURSES,
    instructors,
    staff,
    vehicles,
    lessons,
    attendance,
    payments,
    licences,
    testAttempts,
    activities: [
      { id: "ACT-1", title: "Fee payment received", detail: "₹10,500 via UPI • Aarav Joshi", timestamp: "18m ago", kind: "payment" },
      { id: "ACT-2", title: "New student registration", detail: "Rohan Kulkarni • Car + Licence", timestamp: "1h ago", kind: "student" },
      { id: "ACT-3", title: "Lesson completed", detail: "Aarav Joshi with Anjali Patil", timestamp: "2h ago", kind: "lesson" },
      { id: "ACT-4", title: "Vehicle moved to Maintenance", detail: "MH-12-FG-08 (Dzire) service check", timestamp: "4h ago", kind: "fleet" },
    ],
    resolvedActionIds: [],
    monthlySeries: INITIAL_MONTHLY_SERIES,
    settings: INITIAL_SETTINGS,
  };
}

export function loadOwnerState(): PersistedOwnerState {
  if (typeof window === "undefined") {
    return createInitialSeedState();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialSeedState();
    const parsed = JSON.parse(raw) as PersistedOwnerState;
    if (!parsed || parsed.version !== STATE_VERSION || !Array.isArray(parsed.students)) {
      return createInitialSeedState();
    }
    return parsed;
  } catch {
    return createInitialSeedState();
  }
}

export function saveOwnerState(state: PersistedOwnerState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in demo mode
  }
}

export function clearOwnerState(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
