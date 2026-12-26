"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertCircle, AlertTriangle } from "lucide-react";
import {
  addDaysISO,
  checkLessonConflict,
  formatINR,
  formatTime12h,
  getTodayISO,
} from "@/services/owner-mock.service";
import { LessonStatus, PaymentMode, QuickActionKind } from "@/types/owner";
import { ModalShell } from "./ModalShell";
import { useOwnerStore } from "./OwnerStoreProvider";
import { StatusPill } from "./StatusPill";

const TITLES: Record<QuickActionKind, string> = {
  "add-student": "Add New Student",
  "add-instructor": "Add Instructor",
  "add-vehicle": "Add Vehicle",
  "schedule-lesson": "Schedule Lesson",
  "record-payment": "Record Payment",
};

const inputCls =
  "mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400";

interface PrerequisiteHint {
  message: string;
  links: Array<{ label: string; href: string }>;
}

export function QuickActionModals() {
  const {
    activeQuickAction,
    quickActionPrefill,
    closeQuickAction,
    courses,
    instructors,
    vehicles,
    students,
    lessons,
    settings,
    getStudentBalance,
    addStudent,
    addInstructor,
    addVehicle,
    addLesson,
    recordPayment,
    editingLesson,
    setEditingLesson,
    updateLesson,
    viewingLesson,
    setViewingLesson,
  } = useOwnerStore();

  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});

  useEffect(() => {
    setError(null);
    const today = getTodayISO();
    if (activeQuickAction === "add-student") {
      const c = courses.find((x) => x.status === "Active") ?? courses[0];
      setForm({
        name: "",
        phone: "",
        email: "",
        address: "",
        courseId: c?.id ?? "",
        instructorId: instructors[0]?.id ?? "",
        totalFee: c ? String(c.fee) : "",
      });
    } else if (activeQuickAction === "add-instructor") {
      setForm({
        name: "",
        phone: "",
        email: "",
        shiftStart: "06:00",
        shiftEnd: "14:00",
        specialty: "Car Learner",
        experienceYears: "3",
        isWoman: "no",
        assignedVehicleId: "",
      });
    } else if (activeQuickAction === "add-vehicle") {
      setForm({
        reg: "",
        model: "",
        type: "Car",
        fuelType: "Petrol",
        year: "2025",
        odometerKm: "5000",
        insuranceExpiry: addDaysISO(today, 365),
        pucExpiry: addDaysISO(today, 180),
        assignedInstructorId: "",
      });
    } else if (activeQuickAction === "schedule-lesson") {
      const st =
        students.find((s) => s.id === quickActionPrefill) ?? students[0];
      const cr = courses.find((c) => c.id === st?.courseId) ?? courses[0];
      const availVeh = vehicles.find((v) => v.status !== "Maintenance") ?? vehicles[0];
      const availIns =
        instructors.find((i) => i.id === st?.instructorId) ??
        instructors.find((i) => i.status !== "Off Duty" && i.status !== "On Leave") ??
        instructors[0];
      setForm({
        studentId: st?.id ?? "",
        instructorId: availIns?.id ?? "",
        vehicleId: availVeh?.id ?? "",
        courseId: cr?.id ?? "",
        date: today,
        startTime: "11:00",
        durationMin: String(cr?.lessonDurationMin ?? 45),
        pickup: st?.address || "School Gate",
        notes: "",
      });
    } else if (activeQuickAction === "record-payment") {
      const st =
        students.find((s) => s.id === quickActionPrefill) ?? students[0];
      const bal = st ? getStudentBalance(st.id) : null;
      setForm({
        studentId: st?.id ?? "",
        date: today,
        schoolFee: st
          ? String(bal && bal.pendingBalance > 0 ? bal.pendingBalance : 3500)
          : "",
        govtFee: "0",
        mode: "UPI",
        reference: "",
        notes: "",
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeQuickAction, quickActionPrefill]);

  useEffect(() => {
    if (!editingLesson) return;
    setError(null);
    setForm({
      studentId: editingLesson.studentId,
      instructorId: editingLesson.instructorId,
      vehicleId: editingLesson.vehicleId,
      courseId: editingLesson.courseId,
      date: editingLesson.date,
      startTime: editingLesson.startTime,
      durationMin: String(editingLesson.durationMin),
      pickup: editingLesson.pickup,
      notes: editingLesson.notes ?? "",
      status: editingLesson.status,
    });
  }, [editingLesson]);

  const missingPrerequisite = useMemo<PrerequisiteHint | null>(() => {
    if (activeQuickAction === "add-student" && courses.length === 0) {
      return {
        message: "No courses found yet. Please create a course before adding a student.",
        links: [{ label: "Go to Courses", href: "/owner/courses" }],
      };
    }
    if (activeQuickAction === "schedule-lesson") {
      const missing: Array<{ name: string; label: string; href: string }> = [];
      if (students.length === 0) {
        missing.push({ name: "a student", label: "Add Student", href: "/owner/students" });
      }
      if (instructors.length === 0) {
        missing.push({ name: "an instructor", label: "Add Instructor", href: "/owner/instructors" });
      }
      if (vehicles.length === 0) {
        missing.push({ name: "a vehicle", label: "Add Vehicle", href: "/owner/vehicles" });
      }
      if (missing.length > 0) {
        return {
          message: `Please add ${missing.map((m) => m.name).join(", ")} before scheduling a lesson.`,
          links: missing.map((m) => ({ label: m.label, href: m.href })),
        };
      }
    }
    if (activeQuickAction === "record-payment" && students.length === 0) {
      return {
        message: "No students found yet. Please add a student before recording a payment.",
        links: [{ label: "Go to Students", href: "/owner/students" }],
      };
    }
    return null;
  }, [activeQuickAction, courses.length, students.length, instructors.length, vehicles.length]);

  const conflictInfo = useMemo(() => {
    if (activeQuickAction !== "schedule-lesson" && !editingLesson) return null;
    if (!form.date || !form.startTime || !form.instructorId || !form.vehicleId) return null;
    return checkLessonConflict({
      date: form.date,
      startTime: form.startTime,
      durationMin: Number(form.durationMin) || 45,
      instructorId: form.instructorId,
      vehicleId: form.vehicleId,
      excludeLessonId: editingLesson?.id,
      lessons,
      instructors,
      vehicles,
      settings,
    });
  }, [activeQuickAction, editingLesson, form, lessons, instructors, vehicles, settings]);

  const setField = (k: string, v: string) => {
    setForm((prev) => ({ ...prev, [k]: v }));
    if (error) setError(null);
  };

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQuickAction) return;

    if (activeQuickAction === "add-student") {
      if (!form.name?.trim()) return setError("Student name is required.");
      const digits = (form.phone ?? "").replace(/\D/g, "");
      if (!/^\d{10}$/.test(digits)) return setError("Enter a valid 10-digit mobile number.");
      const c = courses.find((x) => x.id === form.courseId) ?? courses[0];
      if (!c) return setError("Please create a course before adding a student.");
      addStudent({
        name: form.name.trim(),
        phone: digits,
        email: (form.email ?? "").trim(),
        address: (form.address ?? "").trim(),
        courseId: c.id,
        course: c.name,
        enrolledDate: getTodayISO(),
        totalFee: Math.max(0, Number(form.totalFee) || c.fee),
        lessonsDone: 0,
        lessonsTotal: c.totalLessons,
        instructorId: form.instructorId || undefined,
        status: "Active",
      });
    } else if (activeQuickAction === "add-instructor") {
      if (!form.name?.trim()) return setError("Instructor name is required.");
      const digits = (form.phone ?? "").replace(/\D/g, "");
      if (!/^\d{10}$/.test(digits)) return setError("Enter a valid 10-digit mobile number.");
      addInstructor({
        name: form.name.trim(),
        phone: digits,
        email: (form.email ?? "").trim(),
        shiftStart: form.shiftStart || "06:00",
        shiftEnd: form.shiftEnd || "14:00",
        workingDays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
        specialty: form.specialty || "Car Learner",
        isWoman: form.isWoman === "yes",
        experienceYears: Math.max(0, Number(form.experienceYears) || 1),
        rating: 4.5,
        assignedVehicleId: form.assignedVehicleId || "",
        status: "On Shift",
      });
    } else if (activeQuickAction === "add-vehicle") {
      if (!form.reg?.trim()) return setError("Registration number is required.");
      if (!form.model?.trim()) return setError("Vehicle model is required.");
      const today = getTodayISO();
      addVehicle({
        reg: form.reg.trim(),
        model: form.model.trim(),
        type: form.type === "Scooter" ? "Scooter" : "Car",
        fuelType: (form.fuelType as "Petrol" | "CNG" | "Electric") || "Petrol",
        year: Number(form.year) || 2025,
        odometerKm: Math.max(0, Number(form.odometerKm) || 0),
        status: "Available",
        assignedInstructorId: form.assignedInstructorId || "",
        insuranceExpiry: form.insuranceExpiry || addDaysISO(today, 365),
        pucExpiry: form.pucExpiry || addDaysISO(today, 180),
        fitnessExpiry: addDaysISO(today, 730),
        nextServiceKm: (Number(form.odometerKm) || 0) + 5000,
        nextServiceDate: addDaysISO(today, 90),
      });
    } else if (activeQuickAction === "schedule-lesson") {
      if (students.length === 0) return setError("Please add a student before scheduling a lesson.");
      if (instructors.length === 0) return setError("Please add an instructor before scheduling a lesson.");
      if (vehicles.length === 0) return setError("Please add a vehicle before scheduling a lesson.");
      const st = students.find((s) => s.id === form.studentId);
      const ins = instructors.find((i) => i.id === form.instructorId);
      const veh = vehicles.find((v) => v.id === form.vehicleId);
      const cr = courses.find((c) => c.id === form.courseId);
      if (!st) return setError("Please select a student.");
      if (!ins) return setError("Please select an instructor.");
      if (!veh) return setError("Please select a vehicle.");
      if (!form.date) return setError("Please choose a date.");
      const res = addLesson({
        studentId: st.id,
        student: st.name,
        instructorId: ins.id,
        instructor: ins.name,
        vehicleId: veh.id,
        vehicle: veh.reg,
        courseId: cr?.id ?? st.courseId,
        course: cr?.name ?? st.course,
        date: form.date,
        startTime: form.startTime || "10:00",
        durationMin: Number(form.durationMin) || 45,
        pickup: form.pickup || "School Gate",
        notes: form.notes || "",
        status: "Scheduled",
      });
      if (!res.ok) return setError(res.error ?? "Booking conflict detected.");
    } else if (activeQuickAction === "record-payment") {
      const st = students.find((s) => s.id === form.studentId);
      if (!st) return setError("Please select a student before recording a payment.");
      const fee = Number(form.schoolFee);
      if (!fee || fee <= 0) return setError("Enter a valid school fee amount.");
      recordPayment({
        studentId: st.id,
        date: form.date || getTodayISO(),
        schoolFee: fee,
        govtFee: Math.max(0, Number(form.govtFee) || 0),
        mode: (form.mode as PaymentMode) || "UPI",
        reference: form.reference || "",
        notes: form.notes || "",
      });
    }

    closeQuickAction();
  };

  const handleEditLessonSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLesson) return;
    const st = students.find((s) => s.id === form.studentId);
    const ins = instructors.find((i) => i.id === form.instructorId);
    const veh = vehicles.find((v) => v.id === form.vehicleId);
    const cr = courses.find((c) => c.id === form.courseId);
    const res = updateLesson(editingLesson.id, {
      studentId: st?.id ?? editingLesson.studentId,
      student: st?.name ?? editingLesson.student,
      instructorId: ins?.id ?? editingLesson.instructorId,
      instructor: ins?.name ?? editingLesson.instructor,
      vehicleId: veh?.id ?? editingLesson.vehicleId,
      vehicle: veh?.reg ?? editingLesson.vehicle,
      courseId: cr?.id ?? editingLesson.courseId,
      course: cr?.name ?? editingLesson.course,
      date: form.date,
      startTime: form.startTime,
      durationMin: Number(form.durationMin) || 45,
      pickup: form.pickup,
      notes: form.notes,
      status: form.status as LessonStatus,
    });
    if (!res.ok) return setError(res.error ?? "Could not save lesson changes.");
    setEditingLesson(null);
  };

  const selectedPayStudent =
    activeQuickAction === "record-payment" && form.studentId
      ? students.find((s) => s.id === form.studentId) ?? null
      : null;

  const selectedPayStudentBal = selectedPayStudent
    ? getStudentBalance(selectedPayStudent.id)
    : null;

  return (
    <>
      <ModalShell
        open={Boolean(activeQuickAction)}
        onClose={closeQuickAction}
        title={activeQuickAction ? TITLES[activeQuickAction] : ""}
      >
        <form onSubmit={handleQuickSubmit} noValidate className="space-y-3.5">
          {missingPrerequisite && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div className="space-y-1.5">
                <p className="font-medium">{missingPrerequisite.message}</p>
                <div className="flex flex-wrap gap-2">
                  {missingPrerequisite.links.map((lnk) => (
                    <Link
                      key={lnk.href}
                      href={lnk.href}
                      onClick={closeQuickAction}
                      className="font-semibold text-amber-800 underline underline-offset-2 hover:text-amber-950"
                    >
                      {lnk.label}
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          )}

          {(error || (activeQuickAction === "schedule-lesson" && conflictInfo?.hasConflict)) && (
            <p className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error || conflictInfo?.reason}</span>
            </p>
          )}

          {activeQuickAction === "add-student" && (
            <>
              <div>
                <label className="text-xs font-semibold text-slate-700">Full Name *</label>
                <input className={inputCls} value={form.name ?? ""} onChange={(e) => setField("name", e.target.value)} placeholder="e.g., Kabir Verma" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Mobile Number *</label>
                  <input className={inputCls} value={form.phone ?? ""} onChange={(e) => setField("phone", e.target.value)} placeholder="10-digit mobile" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Email</label>
                  <input type="email" className={inputCls} value={form.email ?? ""} onChange={(e) => setField("email", e.target.value)} placeholder="student@example.com" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Course *</label>
                  <select
                    className={inputCls}
                    disabled={courses.length === 0}
                    value={form.courseId ?? ""}
                    onChange={(e) => {
                      const c = courses.find((x) => x.id === e.target.value);
                      setForm((prev) => ({
                        ...prev,
                        courseId: e.target.value,
                        totalFee: c ? String(c.fee) : prev.totalFee,
                      }));
                    }}
                  >
                    {courses.length === 0 ? (
                      <option value="">No courses available</option>
                    ) : (
                      courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({formatINR(c.fee)})
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Course Fee (₹)</label>
                  <input type="number" className={inputCls} value={form.totalFee ?? ""} onChange={(e) => setField("totalFee", e.target.value)} placeholder="0" />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Preferred Instructor</label>
                <select className={inputCls} value={form.instructorId ?? ""} onChange={(e) => setField("instructorId", e.target.value)}>
                  <option value="">Assign later</option>
                  {instructors.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}{i.isWoman ? " (Woman)" : ""}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          {activeQuickAction === "add-instructor" && (
            <>
              <div>
                <label className="text-xs font-semibold text-slate-700">Instructor Name *</label>
                <input className={inputCls} value={form.name ?? ""} onChange={(e) => setField("name", e.target.value)} placeholder="Full name" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Phone *</label>
                  <input className={inputCls} value={form.phone ?? ""} onChange={(e) => setField("phone", e.target.value)} placeholder="10-digit mobile" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Email</label>
                  <input type="email" className={inputCls} value={form.email ?? ""} onChange={(e) => setField("email", e.target.value)} placeholder="instructor@school.in" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Shift Start</label>
                  <input type="time" className={inputCls} value={form.shiftStart ?? "06:00"} onChange={(e) => setField("shiftStart", e.target.value)} />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Shift End</label>
                  <input type="time" className={inputCls} value={form.shiftEnd ?? "14:00"} onChange={(e) => setField("shiftEnd", e.target.value)} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Specialty</label>
                  <input className={inputCls} value={form.specialty ?? ""} onChange={(e) => setField("specialty", e.target.value)} />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Woman Instructor</label>
                  <select className={inputCls} value={form.isWoman ?? "no"} onChange={(e) => setField("isWoman", e.target.value)}>
                    <option value="no">No</option>
                    <option value="yes">Yes</option>
                  </select>
                </div>
              </div>
            </>
          )}

          {activeQuickAction === "add-vehicle" && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Registration No. *</label>
                  <input className={inputCls} value={form.reg ?? ""} onChange={(e) => setField("reg", e.target.value)} placeholder="MH-12-FG-19" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Model *</label>
                  <input className={inputCls} value={form.model ?? ""} onChange={(e) => setField("model", e.target.value)} placeholder="Maruti Swift" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Type</label>
                  <select className={inputCls} value={form.type ?? "Car"} onChange={(e) => setField("type", e.target.value)}>
                    <option value="Car">Car</option>
                    <option value="Scooter">Scooter</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Fuel</label>
                  <select className={inputCls} value={form.fuelType ?? "Petrol"} onChange={(e) => setField("fuelType", e.target.value)}>
                    <option value="Petrol">Petrol</option>
                    <option value="CNG">CNG</option>
                    <option value="Electric">Electric</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Year</label>
                  <input type="number" className={inputCls} value={form.year ?? "2025"} onChange={(e) => setField("year", e.target.value)} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Insurance Expiry</label>
                  <input type="date" className={inputCls} value={form.insuranceExpiry ?? ""} onChange={(e) => setField("insuranceExpiry", e.target.value)} />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Assigned Instructor</label>
                  <select className={inputCls} value={form.assignedInstructorId ?? ""} onChange={(e) => setField("assignedInstructorId", e.target.value)}>
                    <option value="">Unassigned</option>
                    {instructors.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                  </select>
                </div>
              </div>
            </>
          )}

          {activeQuickAction === "schedule-lesson" && (
            <>
              <div>
                <label className="text-xs font-semibold text-slate-700">Student *</label>
                <select
                  className={inputCls}
                  disabled={students.length === 0}
                  value={form.studentId ?? ""}
                  onChange={(e) => {
                    const st = students.find((s) => s.id === e.target.value);
                    const cr = courses.find((c) => c.id === st?.courseId);
                    setForm((prev) => ({
                      ...prev,
                      studentId: e.target.value,
                      courseId: st?.courseId ?? prev.courseId,
                      durationMin: String(cr?.lessonDurationMin ?? prev.durationMin),
                      pickup: st?.address || prev.pickup,
                    }));
                  }}
                >
                  {students.length === 0 ? (
                    <option value="">No students available</option>
                  ) : (
                    students.map((s) => <option key={s.id} value={s.id}>{s.name} — {s.course}</option>)
                  )}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Date *</label>
                  <input type="date" className={inputCls} value={form.date ?? ""} onChange={(e) => setField("date", e.target.value)} />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Start Time *</label>
                  <input type="time" className={inputCls} value={form.startTime ?? "10:00"} onChange={(e) => setField("startTime", e.target.value)} />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Duration</label>
                  <select className={inputCls} value={form.durationMin ?? "45"} onChange={(e) => setField("durationMin", e.target.value)}>
                    <option value="30">30 min</option>
                    <option value="45">45 min</option>
                    <option value="60">60 min</option>
                    <option value="90">90 min</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Instructor *</label>
                  <select
                    className={inputCls}
                    disabled={instructors.length === 0}
                    value={form.instructorId ?? ""}
                    onChange={(e) => setField("instructorId", e.target.value)}
                  >
                    {instructors.length === 0 ? (
                      <option value="">No instructors available</option>
                    ) : (
                      instructors.map((i) => {
                        const busy = conflictInfo?.busyInstructorIds.includes(i.id);
                        const off = i.status === "Off Duty" || i.status === "On Leave";
                        return (
                          <option key={i.id} value={i.id}>
                            {i.name} {busy ? "(Busy)" : off ? `(${i.status})` : "(Available)"}
                          </option>
                        );
                      })
                    )}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Vehicle *</label>
                  <select
                    className={inputCls}
                    disabled={vehicles.length === 0}
                    value={form.vehicleId ?? ""}
                    onChange={(e) => setField("vehicleId", e.target.value)}
                  >
                    {vehicles.length === 0 ? (
                      <option value="">No vehicles available</option>
                    ) : (
                      vehicles.map((v) => {
                        const busy = conflictInfo?.busyVehicleIds.includes(v.id);
                        const maint = v.status === "Maintenance";
                        return (
                          <option key={v.id} value={v.id}>
                            {v.reg} ({v.type}) {maint ? "— Maint" : busy ? "— Busy" : "— Free"}
                          </option>
                        );
                      })
                    )}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Pick-up Point</label>
                <input className={inputCls} value={form.pickup ?? ""} onChange={(e) => setField("pickup", e.target.value)} placeholder="School Gate / Student address" />
              </div>
            </>
          )}

          {activeQuickAction === "record-payment" && (
            <>
              <div>
                <label className="text-xs font-semibold text-slate-700">Student *</label>
                <select
                  className={inputCls}
                  disabled={students.length === 0}
                  value={form.studentId ?? ""}
                  onChange={(e) => {
                    const studentId = e.target.value;
                    if (!studentId) {
                      setForm((prev) => ({ ...prev, studentId: "", schoolFee: "" }));
                      return;
                    }
                    const bal = getStudentBalance(studentId);
                    setForm((prev) => ({
                      ...prev,
                      studentId,
                      schoolFee: String(bal.pendingBalance > 0 ? bal.pendingBalance : 0),
                    }));
                  }}
                >
                  {students.length === 0 ? (
                    <option value="">No students available</option>
                  ) : (
                    students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.course})
                      </option>
                    ))
                  )}
                </select>
                {selectedPayStudentBal && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Total {formatINR(selectedPayStudentBal.totalFee)} • Paid{" "}
                    <span className="font-semibold text-teal-700">{formatINR(selectedPayStudentBal.paidSchoolFee)}</span> • Due{" "}
                    <span className="font-semibold text-rose-600">{formatINR(selectedPayStudentBal.pendingBalance)}</span>
                  </p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">School Fee (₹) *</label>
                  <input type="number" className={inputCls} value={form.schoolFee ?? ""} onChange={(e) => setField("schoolFee", e.target.value)} placeholder="0" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Govt / RTO Fee (₹)</label>
                  <input type="number" className={inputCls} value={form.govtFee ?? "0"} onChange={(e) => setField("govtFee", e.target.value)} />
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                GST ({settings.gstRate}%):{" "}
                <strong className="text-slate-900">
                  {formatINR(Math.round(((Number(form.schoolFee) || 0) * settings.gstRate) / 100))}
                </strong>{" "}
                • Total Receipt:{" "}
                <strong className="text-indigo-700">
                  {formatINR(
                    (Number(form.schoolFee) || 0) +
                      Math.round(((Number(form.schoolFee) || 0) * settings.gstRate) / 100) +
                      (Number(form.govtFee) || 0)
                  )}
                </strong>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Payment Mode</label>
                  <select className={inputCls} value={form.mode ?? "UPI"} onChange={(e) => setField("mode", e.target.value)}>
                    <option value="UPI">UPI</option>
                    <option value="Cash">Cash</option>
                    <option value="Card">Card</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Date</label>
                  <input type="date" className={inputCls} value={form.date ?? ""} onChange={(e) => setField("date", e.target.value)} />
                </div>
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={closeQuickAction}
              className="h-9 cursor-pointer rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={Boolean(missingPrerequisite)}
              className="h-9 cursor-pointer rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-slate-900"
            >
              Save
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Edit Lesson Modal */}
      <ModalShell
        open={Boolean(editingLesson)}
        onClose={() => setEditingLesson(null)}
        title={editingLesson ? `Edit / Reschedule Lesson (${editingLesson.id})` : ""}
      >
        <form onSubmit={handleEditLessonSubmit} className="space-y-3.5">
          {(error || (editingLesson && form.status !== "Cancelled" && conflictInfo?.hasConflict)) && (
            <p className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error || conflictInfo?.reason}</span>
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700">Student</label>
              <select className={inputCls} value={form.studentId ?? ""} onChange={(e) => setField("studentId", e.target.value)}>
                {students.length === 0 ? (
                  <option value={editingLesson?.studentId ?? ""}>{editingLesson?.student ?? "No students available"}</option>
                ) : (
                  students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)
                )}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Status</label>
              <select className={inputCls} value={form.status ?? "Scheduled"} onChange={(e) => setField("status", e.target.value)}>
                <option value="Scheduled">Scheduled</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700">Instructor</label>
              <select className={inputCls} value={form.instructorId ?? ""} onChange={(e) => setField("instructorId", e.target.value)}>
                {instructors.length === 0 ? (
                  <option value={editingLesson?.instructorId ?? ""}>{editingLesson?.instructor ?? "No instructors available"}</option>
                ) : (
                  instructors.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)
                )}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Vehicle</label>
              <select className={inputCls} value={form.vehicleId ?? ""} onChange={(e) => setField("vehicleId", e.target.value)}>
                {vehicles.length === 0 ? (
                  <option value={editingLesson?.vehicleId ?? ""}>{editingLesson?.vehicle ?? "No vehicles available"}</option>
                ) : (
                  vehicles.map((v) => <option key={v.id} value={v.id}>{v.reg} ({v.type})</option>)
                )}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700">Date</label>
              <input type="date" className={inputCls} value={form.date ?? ""} onChange={(e) => setField("date", e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Start Time</label>
              <input type="time" className={inputCls} value={form.startTime ?? ""} onChange={(e) => setField("startTime", e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Duration</label>
              <select className={inputCls} value={form.durationMin ?? "45"} onChange={(e) => setField("durationMin", e.target.value)}>
                <option value="30">30 min</option>
                <option value="45">45 min</option>
                <option value="60">60 min</option>
                <option value="90">90 min</option>
              </select>
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-700">Pick-up Point</label>
            <input className={inputCls} value={form.pickup ?? ""} onChange={(e) => setField("pickup", e.target.value)} />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-700">Notes</label>
            <input className={inputCls} value={form.notes ?? ""} onChange={(e) => setField("notes", e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditingLesson(null)} className="h-9 cursor-pointer rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              Cancel
            </button>
            <button type="submit" className="h-9 cursor-pointer rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-indigo-700">
              Save Changes
            </button>
          </div>
        </form>
      </ModalShell>

      {/* View Lesson Modal */}
      <ModalShell
        open={Boolean(viewingLesson)}
        onClose={() => setViewingLesson(null)}
        title={viewingLesson ? `Lesson ${viewingLesson.id}` : ""}
        size="sm"
      >
        {viewingLesson && (
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">{viewingLesson.student}</h3>
                <p className="text-xs text-slate-500">{viewingLesson.course}</p>
              </div>
              <StatusPill label={viewingLesson.status} />
            </div>

            <dl className="mt-4 space-y-2.5 border-t border-slate-100 pt-4 text-xs">
              <div className="flex justify-between"><dt className="text-slate-500">Instructor</dt><dd className="font-semibold text-slate-800">{viewingLesson.instructor}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Vehicle</dt><dd className="font-mono font-semibold text-slate-800">{viewingLesson.vehicle}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Date &amp; Time</dt><dd className="font-semibold text-slate-800">{viewingLesson.date} • {formatTime12h(viewingLesson.startTime)} ({viewingLesson.durationMin}m)</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Pick-up</dt><dd className="font-semibold text-slate-800">{viewingLesson.pickup}</dd></div>
              {viewingLesson.attendanceStatus && (
                <div className="flex justify-between"><dt className="text-slate-500">Attendance</dt><dd><StatusPill label={viewingLesson.attendanceStatus} /></dd></div>
              )}
              {viewingLesson.notes && (
                <div className="rounded-lg bg-slate-50 p-2.5 text-slate-600">{viewingLesson.notes}</div>
              )}
              {viewingLesson.feedback && (
                <div className="rounded-lg border border-teal-100 bg-teal-50/60 p-2.5 text-teal-800">
                  <strong className="block text-[10px] uppercase tracking-wider">Instructor Feedback</strong>
                  {viewingLesson.feedback}
                </div>
              )}
            </dl>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const lesson = viewingLesson;
                  setViewingLesson(null);
                  setEditingLesson(lesson);
                }}
                className="h-8 cursor-pointer rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Edit / Reschedule
              </button>
              <button
                type="button"
                onClick={() => setViewingLesson(null)}
                className="h-8 cursor-pointer rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </ModalShell>
    </>
  );
}
