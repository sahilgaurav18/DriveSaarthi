/**
 * Centralized single-driving-school content for the DriveSaarthi landing page.
 * Contains no fake statistics, reviews, subscription pricing, or multi-school claims.
 */

export const FEATURES = [
  {
    id: "students",
    title: "Student Management",
    description:
      "Maintain learner profiles, contact details, enrolled courses, documents, and complete training history in one place.",
    icon: "users" as const,
  },
  {
    id: "instructors",
    title: "Instructor Management",
    description:
      "Organize instructor shifts, specialties, vehicle assignments, and availability so lessons stay evenly balanced.",
    icon: "user-check" as const,
  },
  {
    id: "vehicles",
    title: "Vehicle Management",
    description:
      "Track dual-control cars and scooters with availability status, insurance & PUC expiry dates, and maintenance logs.",
    icon: "car" as const,
  },
  {
    id: "courses",
    title: "Course Management",
    description:
      "Configure Two-Wheeler, Car Learner, Car + Licence, and Refresher packages with transparent tuition and lesson counts.",
    icon: "book-open" as const,
  },
  {
    id: "scheduling",
    title: "Lesson Scheduling",
    description:
      "Book daily, weekly, and monthly slots with automatic overlap checks that prevent double-booked instructors or vehicles.",
    icon: "calendar" as const,
  },
  {
    id: "attendance",
    title: "Attendance & Progress",
    description:
      "Mark Present, Absent, or Late sessions, record instructor feedback, and track driving skills from steering to traffic safety.",
    icon: "clipboard-check" as const,
  },
  {
    id: "fees",
    title: "Fee Management",
    description:
      "Record Cash, UPI, Card, or Bank Transfer payments, separate GST and RTO fees, track balances, and print receipts.",
    icon: "credit-card" as const,
  },
  {
    id: "licences",
    title: "Licence Tracking",
    description:
      "Monitor Learner's Licence issue dates, 30-day test eligibility, driving test schedules, DL approvals, and expiry reminders.",
    icon: "file-badge" as const,
  },
] as const;

export const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    title: "Register students",
    description: "Capture enquiries or add learners digitally with contact and ID details.",
  },
  {
    step: "02",
    title: "Enroll in courses",
    description: "Assign a driving course with its configured fee and total lesson allowance.",
  },
  {
    step: "03",
    title: "Schedule lessons",
    description: "Book conflict-free slots with available instructors and training vehicles.",
  },
  {
    step: "04",
    title: "Track driving progress",
    description: "Log attendance, instructor feedback, and core practical skill ratings.",
  },
  {
    step: "05",
    title: "Manage licence applications",
    description: "Track LL applications, 30-day eligibility, test dates, and expiry alerts.",
  },
  {
    step: "06",
    title: "Complete training",
    description: "Close pending fees, issue itemized receipts, and finalize course completion.",
  },
] as const;

export const ROLE_OVERVIEW = [
  {
    role: "Owner",
    summary:
      "Full visibility into daily operations, staff permissions, courses, vehicles, fee collections, reports, and school settings.",
    icon: "shield" as const,
  },
  {
    role: "Staff",
    summary:
      "Handle admissions, enquiries, follow-ups, lesson scheduling, fee receipts, attendance, and licence documentation.",
    icon: "briefcase" as const,
  },
  {
    role: "Instructor",
    summary:
      "View personal schedules and assigned students, mark attendance, update skill progress, and report vehicle issues.",
    icon: "steering" as const,
  },
  {
    role: "Student",
    summary:
      "View enrolled course progress, book lessons, review receipts, check licence status, and take road-sign practice tests.",
    icon: "graduation" as const,
  },
] as const;

export const BENEFITS = [
  {
    title: "Less paperwork",
    description: "Replace scattered registers and paper slips with organized digital records.",
  },
  {
    title: "Organized scheduling",
    description: "Keep morning-to-evening slots clear with built-in conflict prevention.",
  },
  {
    title: "Better student tracking",
    description: "Know every learner's completed lessons, skill readiness, and licence stage.",
  },
  {
    title: "Easier fee management",
    description: "Track part payments, pending balances, GST, and RTO fees cleanly.",
  },
  {
    title: "Organized vehicle maintenance",
    description: "Stay ahead of service logs, insurance renewals, PUC dates, and breakdowns.",
  },
] as const;

export const COURSE_SUMMARY = [
  { name: "Two-Wheeler", fee: "₹3,500", detail: "10 lessons × 30 min • Road signs class" },
  { name: "Car Learner", fee: "₹7,500", detail: "20 lessons × 45 min • Home pick-up & simulator" },
  { name: "Car + Licence", fee: "₹10,500", detail: "Car Learner + LL/DL forms & test-day car" },
  { name: "Refresher", fee: "₹700", detail: "Per 1-hour flexible practice lesson" },
] as const;
