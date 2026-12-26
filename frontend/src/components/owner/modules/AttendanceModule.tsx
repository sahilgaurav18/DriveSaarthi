"use client";

import React, { useEffect, useState } from "react";
import { Check, ClipboardCheck, Save, Trash2, TrendingUp } from "lucide-react";
import {
  formatDateShort,
  formatTime12h,
  getSkillAverage,
  getTodayISO,
  SKILL_LABELS,
} from "@/services/owner-mock.service";
import { AttendanceStatus, DrivingSkills } from "@/types/owner";
import { ConfirmDialog } from "../ConfirmDialog";
import { useOwnerStore } from "../OwnerStoreProvider";
import { StatusPill } from "../StatusPill";

const inputCls =
  "mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

export function AttendanceModule() {
  const {
    students,
    instructors,
    lessons,
    attendance,
    markAttendance,
    deleteAttendance,
    updateStudentSkills,
  } = useOwnerStore();

  const [tab, setTab] = useState<"attendance" | "skills">("attendance");
  const [selectedDate, setSelectedDate] = useState(getTodayISO());
  const [feedbackMap, setFeedbackMap] = useState<Record<string, string>>({});
  const [deleteId, setDeleteId] = useState<string | null>(null);

  // Manual attendance form
  const [manualStudentId, setManualStudentId] = useState(students[0]?.id ?? "");
  const [manualStatus, setManualStatus] = useState<AttendanceStatus>("Present");
  const [manualFeedback, setManualFeedback] = useState("");

  // Skills editor state
  const [skillStudentId, setSkillStudentId] = useState(students[0]?.id ?? "");
  const selectedStudent = students.find((s) => s.id === skillStudentId) ?? students[0];
  const [draftSkills, setDraftSkills] = useState<DrivingSkills>(
    selectedStudent?.skills ?? {
      steering: 0,
      clutchControl: 0,
      gearShifting: 0,
      parking: 0,
      reversing: 0,
      hillStarts: 0,
      trafficAwareness: 0,
      roadSafety: 0,
    }
  );
  const [draftNote, setDraftNote] = useState(selectedStudent?.notes ?? "");

  useEffect(() => {
    if (selectedStudent) {
      setDraftSkills(selectedStudent.skills);
      setDraftNote(selectedStudent.notes ?? "");
    }
  }, [selectedStudent]);

  const dateLessons = lessons.filter(
    (l) => l.date === selectedDate && l.status !== "Cancelled"
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-slate-900">
            Attendance &amp; Driving Progress
          </h1>
          <p className="text-xs text-slate-500">
            Mark Present/Absent/Late, log instructor feedback, and track 6 core driving skills
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
          <button
            type="button"
            onClick={() => setTab("attendance")}
            className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-3 text-xs font-semibold ${
              tab === "attendance" ? "bg-slate-900 text-white" : "text-slate-600"
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" /> Attendance
          </button>
          <button
            type="button"
            onClick={() => setTab("skills")}
            className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-3 text-xs font-semibold ${
              tab === "skills" ? "bg-slate-900 text-white" : "text-slate-600"
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5" /> Skills &amp; Progress
          </button>
        </div>
      </div>

      {tab === "attendance" ? (
        <div className="space-y-4">
          {/* Scheduled lessons for selected date */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Mark Lesson Attendance</h2>
                <p className="text-xs text-slate-500">
                  Marking Present/Late automatically updates the student&apos;s completed lesson count.
                </p>
              </div>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700"
              />
            </div>

            <div className="mt-4 space-y-2.5">
              {dateLessons.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
                  No lessons scheduled on {formatDateShort(selectedDate)}. Use quick log below if needed.
                </p>
              ) : (
                dateLessons.map((l) => (
                  <div
                    key={l.id}
                    className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3.5 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-indigo-700">
                          {formatTime12h(l.startTime)}
                        </span>
                        <span className="text-xs font-bold text-slate-900">{l.student}</span>
                        <span className="text-[11px] text-slate-500">
                          ({l.instructor} • {l.vehicle})
                        </span>
                        {l.attendanceStatus && <StatusPill label={l.attendanceStatus} />}
                      </div>
                      <input
                        type="text"
                        placeholder="Instructor feedback (optional)..."
                        value={feedbackMap[l.id] ?? l.feedback ?? ""}
                        onChange={(e) =>
                          setFeedbackMap((prev) => ({ ...prev, [l.id]: e.target.value }))
                        }
                        className="mt-2 h-8 w-full max-w-md rounded-lg border border-slate-200 bg-[#F6F7F9] px-2.5 text-xs outline-none focus:border-indigo-400 focus:bg-white"
                      />
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {(["Present", "Late", "Absent"] as AttendanceStatus[]).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() =>
                            markAttendance({
                              date: l.date,
                              lessonId: l.id,
                              studentId: l.studentId,
                              instructorId: l.instructorId,
                              status: st,
                              feedback: feedbackMap[l.id] ?? l.feedback ?? "",
                            })
                          }
                          className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                            l.attendanceStatus === st
                              ? st === "Present"
                                ? "border-teal-600 bg-teal-600 text-white"
                                : st === "Late"
                                ? "border-amber-500 bg-amber-500 text-white"
                                : "border-rose-600 bg-rose-600 text-white"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          {l.attendanceStatus === st && <Check className="h-3 w-3" />}
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Quick manual log */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
            <h2 className="text-sm font-semibold text-slate-900">Quick Manual Entry</h2>
            <form
              className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-4"
              onSubmit={(e) => {
                e.preventDefault();
                const st = students.find((s) => s.id === manualStudentId) ?? students[0];
                if (!st) return;
                markAttendance({
                  date: selectedDate,
                  studentId: st.id,
                  instructorId: st.instructorId || instructors[0]?.id || "",
                  status: manualStatus,
                  feedback: manualFeedback.trim(),
                });
                setManualFeedback("");
              }}
            >
              <div>
                <label className="text-[11px] font-semibold text-slate-600">Student</label>
                <select className={inputCls} value={manualStudentId} onChange={(e) => setManualStudentId(e.target.value)}>
                  {students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600">Status</label>
                <select className={inputCls} value={manualStatus} onChange={(e) => setManualStatus(e.target.value as AttendanceStatus)}>
                  <option value="Present">Present</option>
                  <option value="Late">Late</option>
                  <option value="Absent">Absent</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600">Instructor Feedback</label>
                <input className={inputCls} value={manualFeedback} onChange={(e) => setManualFeedback(e.target.value)} placeholder="Session notes..." />
              </div>
              <div className="flex items-end">
                <button type="submit" className="h-9 w-full cursor-pointer rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-indigo-700">
                  Save Attendance
                </button>
              </div>
            </form>
          </section>

          {/* Attendance History */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
            <h2 className="text-sm font-semibold text-slate-900">Attendance History ({attendance.length})</h2>
            <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full min-w-[620px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-3.5 py-2.5">Date</th>
                    <th className="px-3.5 py-2.5">Student</th>
                    <th className="px-3.5 py-2.5">Instructor</th>
                    <th className="px-3.5 py-2.5">Feedback</th>
                    <th className="px-3.5 py-2.5">Status</th>
                    <th className="px-3.5 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {attendance.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="px-3.5 py-2.5 text-slate-600">{formatDateShort(a.date)}</td>
                      <td className="px-3.5 py-2.5 font-semibold text-slate-900">{a.student}</td>
                      <td className="px-3.5 py-2.5 text-slate-600">{a.instructor}</td>
                      <td className="px-3.5 py-2.5 text-slate-600">{a.feedback || "—"}</td>
                      <td className="px-3.5 py-2.5"><StatusPill label={a.status} /></td>
                      <td className="px-3.5 py-2.5 text-right">
                        <button type="button" onClick={() => setDeleteId(a.id)} className="cursor-pointer rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Student selector list */}
          <aside className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:col-span-4">
            <p className="mb-2 px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Select Student
            </p>
            <ul className="max-h-[460px] space-y-1 overflow-y-auto">
              {students.map((s) => {
                const active = s.id === selectedStudent?.id;
                const avg = getSkillAverage(s.skills);
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => setSkillStudentId(s.id)}
                      className={`w-full cursor-pointer rounded-lg border p-2.5 text-left text-xs transition-colors ${
                        active
                          ? "border-indigo-300 bg-indigo-50/70"
                          : "border-transparent hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">{s.name}</span>
                        <span className="font-bold text-indigo-700">{avg}%</span>
                      </div>
                      <p className="text-[10px] text-slate-500">
                        {s.course} • {s.lessonsDone}/{s.lessonsTotal} lessons
                      </p>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-teal-500" style={{ width: `${avg}%` }} />
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>

          {/* Skill sliders editor */}
          {selectedStudent && (
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:col-span-8">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">{selectedStudent.name}</h2>
                  <p className="text-xs text-slate-500">
                    {selectedStudent.course} •{" "}
                    <strong className="text-slate-800">{selectedStudent.lessonsDone}</strong> completed,{" "}
                    <strong className="text-slate-800">
                      {Math.max(0, selectedStudent.lessonsTotal - selectedStudent.lessonsDone)}
                    </strong>{" "}
                    remaining
                  </p>
                </div>
                <div className="rounded-xl bg-indigo-50 px-3.5 py-2 text-center">
                  <p className="text-[10px] font-semibold uppercase text-indigo-600">Overall Skill</p>
                  <p className="text-xl font-bold text-indigo-700">{getSkillAverage(draftSkills)}%</p>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {SKILL_LABELS.map(({ key, label }) => (
                  <div key={key} className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor={`skill-${key}`} className="font-semibold text-slate-800">
                        {label}
                      </label>
                      <span className="font-bold text-indigo-700 tabular-nums">{draftSkills[key]}%</span>
                    </div>
                    <input
                      id={`skill-${key}`}
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={draftSkills[key]}
                      onChange={(e) =>
                        setDraftSkills((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                      }
                      className="mt-2 w-full cursor-pointer accent-indigo-600"
                    />
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full rounded-full transition-all ${
                          draftSkills[key] >= 75
                            ? "bg-teal-500"
                            : draftSkills[key] >= 45
                            ? "bg-indigo-500"
                            : "bg-amber-500"
                        }`}
                        style={{ width: `${draftSkills[key]}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4">
                <label className="text-xs font-semibold text-slate-700">Instructor Feedback Summary</label>
                <textarea
                  rows={2}
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
                  placeholder="Key strengths and areas needing practice before RTO test..."
                />
              </div>

              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={() => updateStudentSkills(selectedStudent.id, draftSkills, draftNote)}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Save className="h-3.5 w-3.5" /> Save Progress
                </button>
              </div>
            </section>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Delete attendance entry?"
        description="Remove this attendance record from history?"
        confirmLabel="Delete"
        onCancel={() => setDeleteId(null)}
        onConfirm={() => {
          if (deleteId) deleteAttendance(deleteId);
          setDeleteId(null);
        }}
      />
    </div>
  );
}

