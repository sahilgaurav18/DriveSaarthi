"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  addDaysISO,
  checkLessonConflict,
  clearOwnerState,
  createInitialSeedState,
  daysUntil,
  DEFAULT_SKILLS,
  formatINR,
  formatTime12h,
  getTodayISO,
  INITIAL_SETTINGS,
  loadOwnerState,
  saveOwnerState,
} from "@/services/owner-mock.service";
import {
  ActionCenterItem,
  ActivityRecord,
  AttendanceRecord,
  AttendanceStatus,
  CourseRecord,
  DrivingSkills,
  InquiryRecord,
  InquiryStatus,
  InstructorRecord,
  LessonRecord,
  LessonStatus,
  LicenceRecord,
  MaintenanceRecord,
  MonthlyMetricPoint,
  PaymentMode,
  PaymentRecord,
  PersistedOwnerState,
  PracticeTestAttempt,
  QuickActionKind,
  SchoolSettings,
  StaffRecord,
  StudentRecord,
  ToastItem,
  VehicleRecord,
  VehicleStatus,
} from "@/types/owner";

export interface StudentBalanceInfo {
  totalFee: number;
  paidSchoolFee: number;
  paidGovtFee: number;
  paidGst: number;
  pendingBalance: number;
  feeStatus: "Paid" | "Part Paid" | "Pending";
}

interface ActionResult {
  ok: boolean;
  error?: string;
}

interface OwnerStoreValue {
  hydrated: boolean;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;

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
  actions: ActionCenterItem[];
  resolvedActionIds: string[];
  monthlySeries: MonthlyMetricPoint[];
  settings: SchoolSettings;

  // Derived helpers
  getStudentBalance: (studentId: string) => StudentBalanceInfo;

  // Modals / Toasts
  activeQuickAction: QuickActionKind | null;
  quickActionPrefill: string; // studentId
  openQuickAction: (kind: QuickActionKind, prefillStudentId?: string) => void;
  closeQuickAction: () => void;

  editingLesson: LessonRecord | null;
  setEditingLesson: (lesson: LessonRecord | null) => void;
  viewingLesson: LessonRecord | null;
  setViewingLesson: (lesson: LessonRecord | null) => void;

  toasts: ToastItem[];
  pushToast: (tone: ToastItem["tone"], title: string, message?: string) => void;
  dismissToast: (id: string) => void;

  // Students CRUD
  addStudent: (input: Omit<StudentRecord, "id" | "skills"> & { skills?: DrivingSkills }) => StudentRecord;
  updateStudent: (id: string, patch: Partial<StudentRecord>) => void;
  deleteStudent: (id: string) => void;
  updateStudentSkills: (id: string, skills: DrivingSkills, feedback?: string) => void;

  // Inquiries CRUD + Convert
  addInquiry: (input: Omit<InquiryRecord, "id" | "createdAt" | "history">) => InquiryRecord;
  updateInquiry: (id: string, patch: Partial<InquiryRecord>, historyNote?: string) => void;
  deleteInquiry: (id: string) => void;
  addInquiryNote: (id: string, note: string, status?: InquiryStatus) => void;
  convertInquiryToStudent: (id: string) => StudentRecord | null;

  // Courses CRUD
  addCourse: (input: Omit<CourseRecord, "id">) => CourseRecord;
  updateCourse: (id: string, patch: Partial<CourseRecord>) => void;
  deleteCourse: (id: string) => void;

  // Instructors CRUD
  addInstructor: (input: Omit<InstructorRecord, "id">) => InstructorRecord;
  updateInstructor: (id: string, patch: Partial<InstructorRecord>) => void;
  deleteInstructor: (id: string) => void;

  // Staff CRUD
  addStaff: (input: Omit<StaffRecord, "id">) => StaffRecord;
  updateStaff: (id: string, patch: Partial<StaffRecord>) => void;
  deleteStaff: (id: string) => void;

  // Vehicles CRUD + Maintenance + Breakdown
  addVehicle: (input: Omit<VehicleRecord, "id" | "maintenanceRecords">) => VehicleRecord;
  updateVehicle: (id: string, patch: Partial<VehicleRecord>) => void;
  updateVehicleStatus: (id: string, status: VehicleStatus) => void;
  deleteVehicle: (id: string) => void;
  addMaintenanceRecord: (vehicleId: string, record: Omit<MaintenanceRecord, "id">) => void;
  deleteMaintenanceRecord: (vehicleId: string, recordId: string) => void;
  reportVehicleBreakdown: (vehicleId: string, description: string, reportedBy: string) => void;

  // Practice test attempts
  recordTestAttempt: (input: Omit<PracticeTestAttempt, "id" | "takenAt">) => PracticeTestAttempt;

  // Lessons CRUD (with overlap validation + sync)
  addLesson: (input: Omit<LessonRecord, "id">) => ActionResult;
  updateLesson: (id: string, patch: Partial<LessonRecord>) => ActionResult;
  cancelLesson: (id: string) => void;
  deleteLesson: (id: string) => void;

  // Attendance
  markAttendance: (input: {
    date: string;
    lessonId?: string;
    studentId: string;
    instructorId: string;
    status: AttendanceStatus;
    feedback: string;
  }) => void;
  deleteAttendance: (id: string) => void;

  // Payments CRUD
  recordPayment: (input: {
    date?: string;
    studentId: string;
    schoolFee: number;
    govtFee: number;
    mode: PaymentMode;
    reference?: string;
    notes?: string;
  }) => PaymentRecord;
  updatePayment: (id: string, patch: Partial<PaymentRecord>) => void;
  deletePayment: (id: string) => void;

  // Licences CRUD
  addLicence: (input: Omit<LicenceRecord, "id">) => LicenceRecord;
  updateLicence: (id: string, patch: Partial<LicenceRecord>) => void;
  deleteLicence: (id: string) => void;

  // Settings & System
  updateSettings: (patch: Partial<SchoolSettings>) => void;
  resetSettings: () => void;
  resetAllDemoData: () => void;
  toggleActionResolved: (id: string) => void;
}

const OwnerStoreContext = createContext<OwnerStoreValue | null>(null);

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase().slice(-5)}${Math.random()
    .toString(36)
    .toUpperCase()
    .slice(2, 4)}`;
}

export function OwnerStoreProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [state, setState] = useState<PersistedOwnerState>(() => createInitialSeedState());
  const [globalSearch, setGlobalSearch] = useState("");

  const [activeQuickAction, setActiveQuickAction] = useState<QuickActionKind | null>(null);
  const [quickActionPrefill, setQuickActionPrefill] = useState("");
  const [editingLesson, setEditingLesson] = useState<LessonRecord | null>(null);
  const [viewingLesson, setViewingLesson] = useState<LessonRecord | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Hydrate from localStorage on client mount
  useEffect(() => {
    setState(loadOwnerState());
    setHydrated(true);
  }, []);

  // Persist to localStorage on changes after hydration
  useEffect(() => {
    if (!hydrated) return;
    saveOwnerState(state);
  }, [state, hydrated]);

  const pushToast = useCallback(
    (tone: ToastItem["tone"], title: string, message?: string) => {
      const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, tone, title, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3800);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addActivity = useCallback(
    (prev: PersistedOwnerState, kind: ActivityRecord["kind"], title: string, detail: string): ActivityRecord[] => {
      const entry: ActivityRecord = {
        id: makeId("ACT"),
        kind,
        title,
        detail,
        timestamp: "Just now",
      };
      return [entry, ...prev.activities.slice(0, 19)];
    },
    []
  );

  const openQuickAction = useCallback((kind: QuickActionKind, prefillStudentId = "") => {
    setQuickActionPrefill(prefillStudentId);
    setActiveQuickAction(kind);
  }, []);

  const closeQuickAction = useCallback(() => {
    setActiveQuickAction(null);
    setQuickActionPrefill("");
  }, []);

  // Derived student fee balance helper
  const getStudentBalance = useCallback(
    (studentId: string): StudentBalanceInfo => {
      const student = state.students.find((s) => s.id === studentId);
      const totalFee = student?.totalFee ?? 0;
      let paidSchoolFee = 0;
      let paidGovtFee = 0;
      let paidGst = 0;
      for (const p of state.payments) {
        if (p.studentId === studentId) {
          paidSchoolFee += p.schoolFee;
          paidGovtFee += p.govtFee;
          paidGst += p.gstAmount;
        }
      }
      const pendingBalance = Math.max(0, totalFee - paidSchoolFee);
      const feeStatus: StudentBalanceInfo["feeStatus"] =
        totalFee === 0 || pendingBalance === 0
          ? "Paid"
          : paidSchoolFee > 0
          ? "Part Paid"
          : "Pending";
      return { totalFee, paidSchoolFee, paidGovtFee, paidGst, pendingBalance, feeStatus };
    },
    [state.students, state.payments]
  );

  // Dynamically generate Smart Action Center alerts from LIVE data
  const actions = useMemo<ActionCenterItem[]>(() => {
    const list: ActionCenterItem[] = [];
    const today = getTodayISO();

    // 1. Pending fees (top 2)
    if (state.settings.notifications.pendingFees) {
      const dueStudents = state.students
        .map((s) => ({ student: s, bal: getStudentBalance(s.id) }))
        .filter((x) => x.bal.pendingBalance > 0)
        .sort((a, b) => b.bal.pendingBalance - a.bal.pendingBalance)
        .slice(0, 2);

      for (const { student, bal } of dueStudents) {
        list.push({
          id: `SA-PAY-${student.id}`,
          category: "payment",
          title: `Pending fee: ${student.name}`,
          meta: `${formatINR(bal.pendingBalance)} due • ${student.course}`,
          ctaLabel: "Record Payment",
          quickAction: "record-payment",
          prefillStudentId: student.id,
          priority: bal.pendingBalance >= 4000 ? "High" : "Medium",
        });
      }
    }

    // 2. Upcoming lesson today
    if (state.settings.notifications.lessonReminders) {
      const nextLesson = state.lessons.find(
        (l) => l.date === today && (l.status === "Scheduled" || l.status === "In Progress")
      );
      if (nextLesson) {
        list.push({
          id: `SA-LS-${nextLesson.id}`,
          category: "lesson",
          title: `Lesson: ${nextLesson.student} (${formatTime12h(nextLesson.startTime)})`,
          meta: `${nextLesson.instructor} • ${nextLesson.vehicle}`,
          ctaLabel: "View Lesson",
          lessonId: nextLesson.id,
          priority: "Medium",
        });
      }
    }

    // 3. Maintenance / expiring insurance or PUC
    if (state.settings.notifications.vehicleMaintenance) {
      const alertVehicle = state.vehicles.find(
        (v) =>
          v.status === "Maintenance" ||
          daysUntil(v.insuranceExpiry) <= 30 ||
          daysUntil(v.pucExpiry) <= 20
      );
      if (alertVehicle) {
        const reason =
          alertVehicle.status === "Maintenance"
            ? "Currently in maintenance"
            : daysUntil(alertVehicle.insuranceExpiry) <= 30
            ? `Insurance due in ${daysUntil(alertVehicle.insuranceExpiry)}d`
            : `PUC due in ${daysUntil(alertVehicle.pucExpiry)}d`;
        list.push({
          id: `SA-VH-${alertVehicle.id}`,
          category: "maintenance",
          title: `Fleet alert: ${alertVehicle.reg}`,
          meta: `${alertVehicle.model} • ${reason}`,
          ctaLabel: "Open Vehicles",
          href: "/owner/vehicles",
          priority: "High",
        });
      }
    }

    // 4. Inquiry follow-ups
    if (state.settings.notifications.inquiryFollowup) {
      const openInq = state.inquiries.find(
        (i) => i.status === "New" || i.status === "Follow-up" || i.status === "Contacted"
      );
      if (openInq) {
        list.push({
          id: `SA-INQ-${openInq.id}`,
          category: "followup",
          title: `Follow-up: ${openInq.name}`,
          meta: `${openInq.courseInterest} • ${openInq.status}`,
          ctaLabel: "View Inquiries",
          href: "/owner/enquiries",
          priority: openInq.followUpDate <= today ? "High" : "Medium",
        });
      }
    }

    // 5. Licence expiry reminder
    if (state.settings.notifications.licenceExpiry) {
      const expLic = state.licences.find(
        (l) => l.expiryDate && daysUntil(l.expiryDate) <= 30 && l.status !== "Rejected"
      );
      if (expLic) {
        const d = daysUntil(expLic.expiryDate);
        list.push({
          id: `SA-LIC-${expLic.id}`,
          category: "licence",
          title: `Licence expiry: ${expLic.student}`,
          meta: d < 0 ? `Expired ${Math.abs(d)}d ago` : `Expires in ${d} days`,
          ctaLabel: "View Licences",
          href: "/owner/licences",
          priority: "High",
        });
      }
    }

    return list;
  }, [
    state.students,
    state.lessons,
    state.vehicles,
    state.inquiries,
    state.licences,
    state.settings.notifications,
    getStudentBalance,
  ]);

  // ---------------- STUDENTS ----------------
  const addStudent: OwnerStoreValue["addStudent"] = useCallback(
    (input) => {
      const record: StudentRecord = {
        ...input,
        id: makeId("ST"),
        skills: input.skills ?? { ...DEFAULT_SKILLS },
      };
      setState((prev) => ({
        ...prev,
        students: [record, ...prev.students],
        monthlySeries: prev.monthlySeries.map((m, i) =>
          i === prev.monthlySeries.length - 1 ? { ...m, enrollments: m.enrollments + 1 } : m
        ),
        activities: addActivity(prev, "student", "New student registered", `${record.name} • ${record.course}`),
      }));
      pushToast("success", "Student added", `${record.name} enrolled in ${record.course}.`);
      return record;
    },
    [addActivity, pushToast]
  );

  const updateStudent: OwnerStoreValue["updateStudent"] = useCallback(
    (id, patch) => {
      setState((prev) => {
        const target = prev.students.find((s) => s.id === id);
        if (!target) return prev;
        const updated: StudentRecord = { ...target, ...patch };
        return {
          ...prev,
          students: prev.students.map((s) => (s.id === id ? updated : s)),
          lessons:
            patch.name && patch.name !== target.name
              ? prev.lessons.map((l) => (l.studentId === id ? { ...l, student: patch.name! } : l))
              : prev.lessons,
          payments:
            patch.name && patch.name !== target.name
              ? prev.payments.map((p) => (p.studentId === id ? { ...p, student: patch.name! } : p))
              : prev.payments,
          licences:
            patch.name && patch.name !== target.name
              ? prev.licences.map((lic) => (lic.studentId === id ? { ...lic, student: patch.name! } : lic))
              : prev.licences,
          activities: addActivity(prev, "student", "Student updated", `${updated.name} (${updated.course})`),
        };
      });
      pushToast("success", "Student updated", "Changes saved successfully.");
    },
    [addActivity, pushToast]
  );

  const deleteStudent: OwnerStoreValue["deleteStudent"] = useCallback(
    (id) => {
      const target = state.students.find((s) => s.id === id);
      setState((prev) => ({
        ...prev,
        students: prev.students.filter((s) => s.id !== id),
        activities: target
          ? addActivity(prev, "student", "Student removed", `${target.name} (${target.id})`)
          : prev.activities,
      }));
      if (target) pushToast("info", "Student removed", `${target.name} has been deleted.`);
    },
    [state.students, addActivity, pushToast]
  );

  const updateStudentSkills: OwnerStoreValue["updateStudentSkills"] = useCallback(
    (id, skills, feedback) => {
      setState((prev) => {
        const target = prev.students.find((s) => s.id === id);
        if (!target) return prev;
        return {
          ...prev,
          students: prev.students.map((s) =>
            s.id === id ? { ...s, skills, notes: feedback !== undefined ? feedback : s.notes } : s
          ),
          activities: addActivity(prev, "lesson", "Driving skills updated", `${target.name}`),
        };
      });
      pushToast("success", "Progress saved", "Driving skill ratings updated.");
    },
    [addActivity, pushToast]
  );

  // ---------------- INQUIRIES ----------------
  const addInquiry: OwnerStoreValue["addInquiry"] = useCallback(
    (input) => {
      const today = getTodayISO();
      const record: InquiryRecord = {
        ...input,
        id: makeId("INQ"),
        createdAt: today,
        history: [
          {
            id: makeId("IH"),
            date: today,
            note: input.notes || `New ${input.source} inquiry created.`,
            status: input.status,
          },
        ],
      };
      setState((prev) => ({
        ...prev,
        inquiries: [record, ...prev.inquiries],
        activities: addActivity(prev, "inquiry", "New inquiry added", `${record.name} • ${record.courseInterest}`),
      }));
      pushToast("success", "Inquiry added", `${record.name} added to follow-up pipeline.`);
      return record;
    },
    [addActivity, pushToast]
  );

  const updateInquiry: OwnerStoreValue["updateInquiry"] = useCallback(
    (id, patch, historyNote) => {
      const today = getTodayISO();
      setState((prev) => ({
        ...prev,
        inquiries: prev.inquiries.map((inq) => {
          if (inq.id !== id) return inq;
          const nextStatus = patch.status ?? inq.status;
          const shouldLog = historyNote || (patch.status && patch.status !== inq.status);
          return {
            ...inq,
            ...patch,
            history: shouldLog
              ? [
                  {
                    id: makeId("IH"),
                    date: today,
                    note: historyNote ?? `Status updated to ${nextStatus}.`,
                    status: nextStatus,
                  },
                  ...inq.history,
                ]
              : inq.history,
          };
        }),
      }));
      pushToast("info", "Inquiry updated", "Changes saved.");
    },
    [pushToast]
  );

  const addInquiryNote: OwnerStoreValue["addInquiryNote"] = useCallback(
    (id, note, status) => {
      const today = getTodayISO();
      setState((prev) => ({
        ...prev,
        inquiries: prev.inquiries.map((inq) => {
          if (inq.id !== id) return inq;
          const nextStatus = status ?? inq.status;
          return {
            ...inq,
            status: nextStatus,
            history: [
              { id: makeId("IH"), date: today, note, status: nextStatus },
              ...inq.history,
            ],
          };
        }),
      }));
      pushToast("success", "Follow-up logged", "Note added to inquiry history.");
    },
    [pushToast]
  );

  const deleteInquiry: OwnerStoreValue["deleteInquiry"] = useCallback(
    (id) => {
      const target = state.inquiries.find((i) => i.id === id);
      setState((prev) => ({
        ...prev,
        inquiries: prev.inquiries.filter((i) => i.id !== id),
      }));
      if (target) pushToast("info", "Inquiry deleted", `${target.name} removed.`);
    },
    [state.inquiries, pushToast]
  );

  const convertInquiryToStudent: OwnerStoreValue["convertInquiryToStudent"] = useCallback(
    (id) => {
      const inq = state.inquiries.find((i) => i.id === id);
      if (!inq || inq.status === "Converted") return null;
      const matchedCourse =
        state.courses.find((c) => c.id === inq.courseId) ??
        state.courses.find((c) => c.name === inq.courseInterest) ??
        state.courses[0];
      const today = getTodayISO();
      const newStudent: StudentRecord = {
        id: makeId("ST"),
        name: inq.name,
        phone: inq.phone,
        email: inq.email || "",
        address: "",
        courseId: matchedCourse.id,
        course: matchedCourse.name,
        enrolledDate: today,
        totalFee: matchedCourse.fee,
        lessonsDone: 0,
        lessonsTotal: matchedCourse.totalLessons,
        notes: `Converted from inquiry ${inq.id}. ${inq.notes}`.trim(),
        status: "Active",
        skills: { ...DEFAULT_SKILLS },
      };
      setState((prev) => ({
        ...prev,
        students: [newStudent, ...prev.students],
        inquiries: prev.inquiries.map((item) =>
          item.id === id
            ? {
                ...item,
                status: "Converted",
                convertedStudentId: newStudent.id,
                history: [
                  {
                    id: makeId("IH"),
                    date: today,
                    note: `Converted to registered student (${newStudent.id}).`,
                    status: "Converted",
                  },
                  ...item.history,
                ],
              }
            : item
        ),
        monthlySeries: prev.monthlySeries.map((m, idx) =>
          idx === prev.monthlySeries.length - 1 ? { ...m, enrollments: m.enrollments + 1 } : m
        ),
        activities: addActivity(
          prev,
          "student",
          "Inquiry converted to student",
          `${newStudent.name} • ${newStudent.course}`
        ),
      }));
      pushToast(
        "success",
        "Inquiry converted!",
        `${newStudent.name} is now registered in ${newStudent.course} (${newStudent.id}).`
      );
      return newStudent;
    },
    [state.inquiries, state.courses, addActivity, pushToast]
  );

  // ---------------- COURSES ----------------
  const addCourse: OwnerStoreValue["addCourse"] = useCallback(
    (input) => {
      const record: CourseRecord = { ...input, id: makeId("CRS") };
      setState((prev) => ({
        ...prev,
        courses: [...prev.courses, record],
        activities: addActivity(prev, "course", "Course created", `${record.name} • ${formatINR(record.fee)}`),
      }));
      pushToast("success", "Course created", `${record.name} is now listed.`);
      return record;
    },
    [addActivity, pushToast]
  );

  const updateCourse: OwnerStoreValue["updateCourse"] = useCallback(
    (id, patch) => {
      setState((prev) => {
        const target = prev.courses.find((c) => c.id === id);
        if (!target) return prev;
        const updated = { ...target, ...patch };
        return {
          ...prev,
          courses: prev.courses.map((c) => (c.id === id ? updated : c)),
          // Sync course name across students & lessons if renamed
          students:
            patch.name && patch.name !== target.name
              ? prev.students.map((s) => (s.courseId === id ? { ...s, course: patch.name! } : s))
              : prev.students,
          lessons:
            patch.name && patch.name !== target.name
              ? prev.lessons.map((l) => (l.courseId === id ? { ...l, course: patch.name! } : l))
              : prev.lessons,
          activities: addActivity(prev, "course", "Course updated", `${updated.name}`),
        };
      });
      pushToast("success", "Course updated", "Course details saved.");
    },
    [addActivity, pushToast]
  );

  const deleteCourse: OwnerStoreValue["deleteCourse"] = useCallback(
    (id) => {
      const target = state.courses.find((c) => c.id === id);
      setState((prev) => ({
        ...prev,
        courses: prev.courses.filter((c) => c.id !== id),
        activities: target
          ? addActivity(prev, "course", "Course removed", target.name)
          : prev.activities,
      }));
      if (target) pushToast("info", "Course deleted", `${target.name} removed.`);
    },
    [state.courses, addActivity, pushToast]
  );

  // ---------------- INSTRUCTORS ----------------
  const addInstructor: OwnerStoreValue["addInstructor"] = useCallback(
    (input) => {
      const record: InstructorRecord = { ...input, id: makeId("INS") };
      setState((prev) => ({
        ...prev,
        instructors: [record, ...prev.instructors],
        vehicles: record.assignedVehicleId
          ? prev.vehicles.map((v) =>
              v.id === record.assignedVehicleId ? { ...v, assignedInstructorId: record.id } : v
            )
          : prev.vehicles,
        activities: addActivity(prev, "instructor", "Instructor added", `${record.name} • ${record.specialty}`),
      }));
      pushToast("success", "Instructor added", `${record.name} added to team.`);
      return record;
    },
    [addActivity, pushToast]
  );

  const updateInstructor: OwnerStoreValue["updateInstructor"] = useCallback(
    (id, patch) => {
      setState((prev) => {
        const target = prev.instructors.find((i) => i.id === id);
        if (!target) return prev;
        const updated = { ...target, ...patch };
        return {
          ...prev,
          instructors: prev.instructors.map((i) => (i.id === id ? updated : i)),
          lessons:
            patch.name && patch.name !== target.name
              ? prev.lessons.map((l) => (l.instructorId === id ? { ...l, instructor: patch.name! } : l))
              : prev.lessons,
          vehicles:
            patch.assignedVehicleId !== undefined
              ? prev.vehicles.map((v) => {
                  if (v.id === patch.assignedVehicleId) return { ...v, assignedInstructorId: id };
                  if (v.assignedInstructorId === id && v.id !== patch.assignedVehicleId) {
                    return { ...v, assignedInstructorId: "" };
                  }
                  return v;
                })
              : prev.vehicles,
          activities: addActivity(prev, "instructor", "Instructor updated", `${updated.name} (${updated.status})`),
        };
      });
      pushToast("success", "Instructor updated", "Availability and details saved.");
    },
    [addActivity, pushToast]
  );

  const deleteInstructor: OwnerStoreValue["deleteInstructor"] = useCallback(
    (id) => {
      const target = state.instructors.find((i) => i.id === id);
      setState((prev) => ({
        ...prev,
        instructors: prev.instructors.filter((i) => i.id !== id),
        vehicles: prev.vehicles.map((v) =>
          v.assignedInstructorId === id ? { ...v, assignedInstructorId: "" } : v
        ),
      }));
      if (target) pushToast("info", "Instructor removed", `${target.name} removed.`);
    },
    [state.instructors, pushToast]
  );

  // ---------------- VEHICLES ----------------
  const addVehicle: OwnerStoreValue["addVehicle"] = useCallback(
    (input) => {
      const record: VehicleRecord = {
        ...input,
        id: makeId("VH"),
        reg: input.reg.toUpperCase(),
        maintenanceRecords: [],
      };
      setState((prev) => ({
        ...prev,
        vehicles: [record, ...prev.vehicles],
        activities: addActivity(prev, "fleet", "Vehicle added", `${record.reg} (${record.model})`),
      }));
      pushToast("success", "Vehicle added", `${record.reg} added to fleet.`);
      return record;
    },
    [addActivity, pushToast]
  );

  const updateVehicle: OwnerStoreValue["updateVehicle"] = useCallback(
    (id, patch) => {
      setState((prev) => {
        const target = prev.vehicles.find((v) => v.id === id);
        if (!target) return prev;
        const nextReg = patch.reg ? patch.reg.toUpperCase() : target.reg;
        return {
          ...prev,
          vehicles: prev.vehicles.map((v) => (v.id === id ? { ...v, ...patch, reg: nextReg } : v)),
          lessons:
            nextReg !== target.reg
              ? prev.lessons.map((l) => (l.vehicleId === id ? { ...l, vehicle: nextReg } : l))
              : prev.lessons,
          activities: addActivity(prev, "fleet", "Vehicle updated", `${nextReg}`),
        };
      });
      pushToast("success", "Vehicle updated", "Fleet record saved.");
    },
    [addActivity, pushToast]
  );

  const updateVehicleStatus: OwnerStoreValue["updateVehicleStatus"] = useCallback(
    (id, status) => {
      const target = state.vehicles.find((v) => v.id === id);
      setState((prev) => ({
        ...prev,
        vehicles: prev.vehicles.map((v) => (v.id === id ? { ...v, status } : v)),
        activities: target
          ? addActivity(prev, "fleet", `Vehicle → ${status}`, `${target.reg} (${target.model})`)
          : prev.activities,
      }));
      if (target) pushToast("info", "Fleet status updated", `${target.reg} is now ${status}.`);
    },
    [state.vehicles, addActivity, pushToast]
  );

  const deleteVehicle: OwnerStoreValue["deleteVehicle"] = useCallback(
    (id) => {
      const target = state.vehicles.find((v) => v.id === id);
      setState((prev) => ({
        ...prev,
        vehicles: prev.vehicles.filter((v) => v.id !== id),
        instructors: prev.instructors.map((i) =>
          i.assignedVehicleId === id ? { ...i, assignedVehicleId: "" } : i
        ),
      }));
      if (target) pushToast("info", "Vehicle removed", `${target.reg} deleted.`);
    },
    [state.vehicles, pushToast]
  );

  const addMaintenanceRecord: OwnerStoreValue["addMaintenanceRecord"] = useCallback(
    (vehicleId, record) => {
      const newRec: MaintenanceRecord = { ...record, id: makeId("MNT") };
      setState((prev) => {
        const target = prev.vehicles.find((v) => v.id === vehicleId);
        return {
          ...prev,
          vehicles: prev.vehicles.map((v) =>
            v.id === vehicleId
              ? {
                  ...v,
                  odometerKm: Math.max(v.odometerKm, record.odometerKm),
                  maintenanceRecords: [newRec, ...v.maintenanceRecords],
                }
              : v
          ),
          activities: target
            ? addActivity(
                prev,
                "fleet",
                `Maintenance logged (${record.type})`,
                `${target.reg} • ${formatINR(record.cost)}`
              )
            : prev.activities,
        };
      });
      pushToast("success", "Maintenance saved", `${record.type} record added.`);
    },
    [addActivity, pushToast]
  );

  const deleteMaintenanceRecord: OwnerStoreValue["deleteMaintenanceRecord"] = useCallback(
    (vehicleId, recordId) => {
      setState((prev) => ({
        ...prev,
        vehicles: prev.vehicles.map((v) =>
          v.id === vehicleId
            ? { ...v, maintenanceRecords: v.maintenanceRecords.filter((m) => m.id !== recordId) }
            : v
        ),
      }));
      pushToast("info", "Maintenance record deleted", "Record removed from history.");
    },
    [pushToast]
  );

  // ---------------- LESSONS ----------------
  const addLesson: OwnerStoreValue["addLesson"] = useCallback(
    (input) => {
      const check = checkLessonConflict({
        date: input.date,
        startTime: input.startTime,
        durationMin: input.durationMin,
        instructorId: input.instructorId,
        vehicleId: input.vehicleId,
        lessons: state.lessons,
        instructors: state.instructors,
        vehicles: state.vehicles,
        settings: state.settings,
      });
      if (check.hasConflict) {
        return { ok: false, error: check.reason ?? "Booking conflict detected." };
      }

      const counted = input.status === "Completed";
      const record: LessonRecord = { ...input, id: makeId("LS"), countedInProgress: counted };
      setState((prev) => ({
        ...prev,
        lessons: [record, ...prev.lessons],
        vehicles:
          input.status === "In Progress"
            ? prev.vehicles.map((v) =>
                v.id === input.vehicleId && v.status !== "Maintenance"
                  ? { ...v, status: "In Lesson" }
                  : v
              )
            : prev.vehicles,
        students: counted
          ? prev.students.map((s) => {
              if (s.id !== input.studentId) return s;
              const nextDone = Math.min(s.lessonsTotal, s.lessonsDone + 1);
              return {
                ...s,
                lessonsDone: nextDone,
                status: nextDone >= s.lessonsTotal ? "Completed" : s.status,
              };
            })
          : prev.students,
        activities: addActivity(
          prev,
          "lesson",
          "Lesson scheduled",
          `${input.student} • ${input.date} at ${formatTime12h(input.startTime)}`
        ),
      }));
      pushToast("success", "Lesson scheduled", `${input.student} booked with ${input.instructor}.`);
      return { ok: true };
    },
    [state.lessons, state.instructors, state.vehicles, state.settings, addActivity, pushToast]
  );

  const updateLesson: OwnerStoreValue["updateLesson"] = useCallback(
    (id, patch) => {
      const existing = state.lessons.find((l) => l.id === id);
      if (!existing) return { ok: false, error: "Lesson not found." };
      const next = { ...existing, ...patch };

      // Check conflict only when time/date/instructor/vehicle changed and not cancelled
      const slotChanged =
        patch.date !== undefined ||
        patch.startTime !== undefined ||
        patch.durationMin !== undefined ||
        patch.instructorId !== undefined ||
        patch.vehicleId !== undefined;

      if (slotChanged && next.status !== "Cancelled") {
        const check = checkLessonConflict({
          date: next.date,
          startTime: next.startTime,
          durationMin: next.durationMin,
          instructorId: next.instructorId,
          vehicleId: next.vehicleId,
          excludeLessonId: id,
          lessons: state.lessons,
          instructors: state.instructors,
          vehicles: state.vehicles,
          settings: state.settings,
        });
        if (check.hasConflict) {
          return { ok: false, error: check.reason ?? "Booking conflict detected." };
        }
      }

      const wasCounted = Boolean(existing.countedInProgress);
      const shouldCount = next.status === "Completed";
      const delta = shouldCount && !wasCounted ? 1 : !shouldCount && wasCounted ? -1 : 0;

      setState((prev) => {
        const nextLessons = prev.lessons.map((l) =>
          l.id === id ? { ...next, countedInProgress: shouldCount } : l
        );
        // Vehicle status auto-sync
        const hasOtherActive = nextLessons.some(
          (l) => l.id !== id && l.vehicleId === next.vehicleId && l.status === "In Progress"
        );
        const nextVehicles = prev.vehicles.map((v) => {
          if (v.id !== next.vehicleId || v.status === "Maintenance") return v;
          if (next.status === "In Progress") return { ...v, status: "In Lesson" as VehicleStatus };
          if (!hasOtherActive && v.status === "In Lesson") {
            return { ...v, status: "Available" as VehicleStatus };
          }
          return v;
        });

        const nextStudents =
          delta !== 0
            ? prev.students.map((s) => {
                if (s.id !== next.studentId) return s;
                const nextDone = Math.max(0, Math.min(s.lessonsTotal, s.lessonsDone + delta));
                const nextStatus: StudentRecord["status"] =
                  nextDone >= s.lessonsTotal
                    ? "Completed"
                    : s.status === "Completed"
                    ? "Active"
                    : s.status;
                return { ...s, lessonsDone: nextDone, status: nextStatus };
              })
            : prev.students;

        return {
          ...prev,
          lessons: nextLessons,
          vehicles: nextVehicles,
          students: nextStudents,
          activities: addActivity(
            prev,
            "lesson",
            patch.status ? `Lesson ${patch.status.toLowerCase()}` : "Lesson updated",
            `${next.student} • ${formatTime12h(next.startTime)}`
          ),
        };
      });

      pushToast("success", "Lesson updated", patch.status ? `Marked as ${patch.status}.` : "Details saved.");
      return { ok: true };
    },
    [state.lessons, state.instructors, state.vehicles, state.settings, addActivity, pushToast]
  );

  const cancelLesson: OwnerStoreValue["cancelLesson"] = useCallback(
    (id) => {
      updateLesson(id, { status: "Cancelled" as LessonStatus });
    },
    [updateLesson]
  );

  const deleteLesson: OwnerStoreValue["deleteLesson"] = useCallback(
    (id) => {
      const target = state.lessons.find((l) => l.id === id);
      setState((prev) => ({
        ...prev,
        lessons: prev.lessons.filter((l) => l.id !== id),
      }));
      if (target) pushToast("info", "Lesson deleted", `${target.student}'s lesson removed.`);
    },
    [state.lessons, pushToast]
  );

  // ---------------- ATTENDANCE ----------------
  const markAttendance: OwnerStoreValue["markAttendance"] = useCallback(
    (input) => {
      const student = state.students.find((s) => s.id === input.studentId);
      const instructor = state.instructors.find((i) => i.id === input.instructorId);
      if (!student) return;

      const record: AttendanceRecord = {
        id: makeId("ATT"),
        date: input.date,
        lessonId: input.lessonId,
        studentId: student.id,
        student: student.name,
        instructorId: instructor?.id ?? "",
        instructor: instructor?.name ?? "Assigned Instructor",
        status: input.status,
        feedback: input.feedback,
        recordedAt: `${input.date} ${new Date().toTimeString().slice(0, 5)}`,
      };

      setState((prev) => {
        const linkedLesson = input.lessonId
          ? prev.lessons.find((l) => l.id === input.lessonId)
          : undefined;
        const alreadyCounted = Boolean(linkedLesson?.countedInProgress);
        const countsAsDone = input.status === "Present" || input.status === "Late";
        const delta = !input.lessonId
          ? countsAsDone
            ? 1
            : 0
          : countsAsDone && !alreadyCounted
          ? 1
          : !countsAsDone && alreadyCounted
          ? -1
          : 0;

        return {
          ...prev,
          attendance: [record, ...prev.attendance],
          lessons: input.lessonId
            ? prev.lessons.map((l) =>
                l.id === input.lessonId
                  ? {
                      ...l,
                      attendanceStatus: input.status,
                      feedback: input.feedback || l.feedback,
                      status: countsAsDone ? "Completed" : l.status,
                      countedInProgress: countsAsDone,
                    }
                  : l
              )
            : prev.lessons,
          students:
            delta !== 0
              ? prev.students.map((s) => {
                  if (s.id !== student.id) return s;
                  const nextDone = Math.max(0, Math.min(s.lessonsTotal, s.lessonsDone + delta));
                  return {
                    ...s,
                    lessonsDone: nextDone,
                    status: nextDone >= s.lessonsTotal ? "Completed" : s.status,
                  };
                })
              : prev.students,
          activities: addActivity(
            prev,
            "lesson",
            `Attendance: ${input.status}`,
            `${student.name} (${input.date})`
          ),
        };
      });
      pushToast("success", "Attendance marked", `${student.name} marked ${input.status}.`);
    },
    [state.students, state.instructors, addActivity, pushToast]
  );

  const deleteAttendance: OwnerStoreValue["deleteAttendance"] = useCallback(
    (id) => {
      setState((prev) => ({
        ...prev,
        attendance: prev.attendance.filter((a) => a.id !== id),
      }));
      pushToast("info", "Attendance removed", "Entry deleted from history.");
    },
    [pushToast]
  );

  // ---------------- PAYMENTS ----------------
  const recordPayment: OwnerStoreValue["recordPayment"] = useCallback(
    (input) => {
      const student = state.students.find((s) => s.id === input.studentId);
      const gstRate = state.settings.gstRate;
      const gstAmount = Math.round((input.schoolFee * gstRate) / 100);
      const existingPaid = state.payments
        .filter((p) => p.studentId === input.studentId)
        .reduce((acc, p) => acc + p.schoolFee, 0);
      const newTotalPaid = existingPaid + input.schoolFee;
      const targetTotal = student?.totalFee ?? input.schoolFee;
      const status: PaymentRecord["status"] =
        newTotalPaid >= targetTotal ? "Paid" : newTotalPaid > 0 ? "Part Paid" : "Pending";

      const payment: PaymentRecord = {
        id: makeId("PAY"),
        receipt: `RCP-${450 + state.payments.length}`,
        date: input.date || getTodayISO(),
        studentId: input.studentId,
        student: student?.name ?? "Unknown Student",
        course: student?.course ?? "Course",
        schoolFee: input.schoolFee,
        govtFee: input.govtFee,
        gstRate,
        gstAmount,
        mode: input.mode,
        reference: input.reference,
        notes: input.notes,
        status,
      };

      setState((prev) => ({
        ...prev,
        payments: [payment, ...prev.payments],
        monthlySeries: prev.monthlySeries.map((m, idx) =>
          idx === prev.monthlySeries.length - 1
            ? {
                ...m,
                schoolFees: m.schoolFees + Math.round((input.schoolFee / 1000) * 10) / 10,
                govtFees: m.govtFees + Math.round((input.govtFee / 1000) * 10) / 10,
              }
            : m
        ),
        activities: addActivity(
          prev,
          "payment",
          "Payment received",
          `${formatINR(input.schoolFee)} via ${input.mode} • ${payment.student}`
        ),
      }));
      pushToast("success", "Payment recorded", `Receipt ${payment.receipt} generated.`);
      return payment;
    },
    [state.students, state.payments, state.settings.gstRate, addActivity, pushToast]
  );

  const updatePayment: OwnerStoreValue["updatePayment"] = useCallback(
    (id, patch) => {
      setState((prev) => ({
        ...prev,
        payments: prev.payments.map((p) => {
          if (p.id !== id) return p;
          const schoolFee = patch.schoolFee ?? p.schoolFee;
          const gstRate = patch.gstRate ?? p.gstRate;
          const gstAmount = Math.round((schoolFee * gstRate) / 100);
          return { ...p, ...patch, schoolFee, gstRate, gstAmount };
        }),
      }));
      pushToast("success", "Payment updated", "Receipt record saved.");
    },
    [pushToast]
  );

  const deletePayment: OwnerStoreValue["deletePayment"] = useCallback(
    (id) => {
      const target = state.payments.find((p) => p.id === id);
      setState((prev) => ({
        ...prev,
        payments: prev.payments.filter((p) => p.id !== id),
      }));
      if (target) pushToast("info", "Payment deleted", `${target.receipt} removed.`);
    },
    [state.payments, pushToast]
  );

  // ---------------- LICENCES ----------------
  const addLicence: OwnerStoreValue["addLicence"] = useCallback(
    (input) => {
      const record: LicenceRecord = { ...input, id: makeId("LIC") };
      setState((prev) => ({
        ...prev,
        licences: [record, ...prev.licences],
        activities: addActivity(prev, "licence", "Licence record added", `${record.student} • ${record.status}`),
      }));
      pushToast("success", "Licence record added", `${record.student} (${record.licenceType}).`);
      return record;
    },
    [addActivity, pushToast]
  );

  const updateLicence: OwnerStoreValue["updateLicence"] = useCallback(
    (id, patch) => {
      setState((prev) => ({
        ...prev,
        licences: prev.licences.map((l) => (l.id === id ? { ...l, ...patch } : l)),
      }));
      pushToast("success", "Licence updated", "Record saved.");
    },
    [pushToast]
  );

  const deleteLicence: OwnerStoreValue["deleteLicence"] = useCallback(
    (id) => {
      setState((prev) => ({
        ...prev,
        licences: prev.licences.filter((l) => l.id !== id),
      }));
      pushToast("info", "Licence deleted", "Record removed.");
    },
    [pushToast]
  );

  // ---------------- STAFF ----------------
  const addStaff: OwnerStoreValue["addStaff"] = useCallback(
    (input) => {
      const record: StaffRecord = { ...input, id: makeId("STF") };
      setState((prev) => ({
        ...prev,
        staff: [record, ...prev.staff],
        activities: addActivity(prev, "settings", "Staff account created", `${record.name} • ${record.roleTitle}`),
      }));
      pushToast("success", "Staff added", `${record.name} added to school team.`);
      return record;
    },
    [addActivity, pushToast]
  );

  const updateStaff: OwnerStoreValue["updateStaff"] = useCallback(
    (id, patch) => {
      setState((prev) => ({
        ...prev,
        staff: prev.staff.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      }));
      pushToast("success", "Staff updated", "Permissions and status saved.");
    },
    [pushToast]
  );

  const deleteStaff: OwnerStoreValue["deleteStaff"] = useCallback(
    (id) => {
      const target = state.staff.find((s) => s.id === id);
      setState((prev) => ({
        ...prev,
        staff: prev.staff.filter((s) => s.id !== id),
      }));
      if (target) pushToast("info", "Staff removed", `${target.name} removed.`);
    },
    [state.staff, pushToast]
  );

  const reportVehicleBreakdown: OwnerStoreValue["reportVehicleBreakdown"] = useCallback(
    (vehicleId, description, reportedBy) => {
      const today = getTodayISO();
      setState((prev) => {
        const target = prev.vehicles.find((v) => v.id === vehicleId);
        if (!target) return prev;
        const log: MaintenanceRecord = {
          id: makeId("MNT"),
          date: today,
          type: "Breakdown",
          description,
          cost: 0,
          odometerKm: target.odometerKm,
          status: "Scheduled",
          reportedBy,
        };
        return {
          ...prev,
          vehicles: prev.vehicles.map((v) =>
            v.id === vehicleId
              ? { ...v, status: "Maintenance", maintenanceRecords: [log, ...v.maintenanceRecords] }
              : v
          ),
          activities: addActivity(
            prev,
            "fleet",
            `Breakdown reported: ${target.reg}`,
            `${reportedBy} • ${description}`
          ),
        };
      });
      pushToast("info", "Breakdown reported", "Vehicle moved to Maintenance and Owner alerted.");
    },
    [addActivity, pushToast]
  );

  const recordTestAttempt: OwnerStoreValue["recordTestAttempt"] = useCallback(
    (input) => {
      const now = `${getTodayISO()} ${new Date().toTimeString().slice(0, 5)}`;
      const attempt: PracticeTestAttempt = { ...input, id: makeId("PTA"), takenAt: now };
      setState((prev) => ({
        ...prev,
        testAttempts: [attempt, ...prev.testAttempts],
        activities: addActivity(
          prev,
          "student",
          `Practice test: ${input.percent}%`,
          `${input.studentName} • ${input.category}`
        ),
      }));
      pushToast(
        input.passed ? "success" : "info",
        input.passed ? "Practice test passed!" : "Practice test completed",
        `Score: ${input.score}/${input.total} (${input.percent}%)`
      );
      return attempt;
    },
    [addActivity, pushToast]
  );

  // ---------------- SETTINGS ----------------
  const updateSettings: OwnerStoreValue["updateSettings"] = useCallback(
    (patch) => {
      setState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          ...patch,
          notifications: patch.notifications
            ? { ...prev.settings.notifications, ...patch.notifications }
            : prev.settings.notifications,
        },
        activities: addActivity(prev, "settings", "Settings updated", "School preferences saved"),
      }));
      pushToast("success", "Settings saved", "Preferences stored locally in browser.");
    },
    [addActivity, pushToast]
  );

  const resetSettings = useCallback(() => {
    setState((prev) => ({ ...prev, settings: INITIAL_SETTINGS }));
    pushToast("info", "Settings reset", "Restored default school settings.");
  }, [pushToast]);

  const resetAllDemoData = useCallback(() => {
    clearOwnerState();
    setState(createInitialSeedState());
    pushToast("info", "Demo data reset", "All 12 modules restored to default sample data.");
  }, [pushToast]);

  const toggleActionResolved = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      resolvedActionIds: prev.resolvedActionIds.includes(id)
        ? prev.resolvedActionIds.filter((x) => x !== id)
        : [...prev.resolvedActionIds, id],
    }));
  }, []);

  // Re-export helper in case needed elsewhere
  void addDaysISO;

  return (
    <OwnerStoreContext.Provider
      value={{
        hydrated,
        globalSearch,
        setGlobalSearch,
        students: state.students,
        inquiries: state.inquiries,
        courses: state.courses,
        instructors: state.instructors,
        staff: state.staff,
        vehicles: state.vehicles,
        lessons: state.lessons,
        attendance: state.attendance,
        payments: state.payments,
        licences: state.licences,
        testAttempts: state.testAttempts,
        activities: state.activities,
        actions,
        resolvedActionIds: state.resolvedActionIds,
        monthlySeries: state.monthlySeries,
        settings: state.settings,
        getStudentBalance,
        activeQuickAction,
        quickActionPrefill,
        openQuickAction,
        closeQuickAction,
        editingLesson,
        setEditingLesson,
        viewingLesson,
        setViewingLesson,
        toasts,
        pushToast,
        dismissToast,
        addStudent,
        updateStudent,
        deleteStudent,
        updateStudentSkills,
        addInquiry,
        updateInquiry,
        deleteInquiry,
        addInquiryNote,
        convertInquiryToStudent,
        addCourse,
        updateCourse,
        deleteCourse,
        addInstructor,
        updateInstructor,
        deleteInstructor,
        addStaff,
        updateStaff,
        deleteStaff,
        addVehicle,
        updateVehicle,
        updateVehicleStatus,
        deleteVehicle,
        addMaintenanceRecord,
        deleteMaintenanceRecord,
        reportVehicleBreakdown,
        recordTestAttempt,
        addLesson,
        updateLesson,
        cancelLesson,
        deleteLesson,
        markAttendance,
        deleteAttendance,
        recordPayment,
        updatePayment,
        deletePayment,
        addLicence,
        updateLicence,
        deleteLicence,
        updateSettings,
        resetSettings,
        resetAllDemoData,
        toggleActionResolved,
      }}
    >
      {children}
    </OwnerStoreContext.Provider>
  );
}

export function useOwnerStore(): OwnerStoreValue {
  const ctx = useContext(OwnerStoreContext);
  if (!ctx) {
    throw new Error("useOwnerStore must be used within OwnerStoreProvider");
  }
  return ctx;
}
