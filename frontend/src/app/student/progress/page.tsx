"use client";

import React, { useMemo } from "react";
import { useOwnerStore } from "@/components/owner/OwnerStoreProvider";
import { StatusPill } from "@/components/owner/StatusPill";
import { getMockSession } from "@/services/auth.service";
import { formatDateShort, getSkillAverage, SKILL_LABELS } from "@/services/owner-mock.service";

export default function StudentProgressPage() {
  const { students, attendance } = useOwnerStore();
  const session = typeof window !== "undefined" ? getMockSession() : null;
  const me = useMemo(
    () =>
      students.find((s) => s.email.toLowerCase() === (session?.email ?? "").toLowerCase()) ??
      students[0],
    [students, session]
  );

  if (!me) return null;
  const myAttendance = attendance.filter((a) => a.studentId === me.id);
  const avg = getSkillAverage(me.skills);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Driving Progress</h1>
          <p className="text-xs text-slate-500">
            {me.lessonsDone} of {me.lessonsTotal} lessons completed • {Math.max(0, me.lessonsTotal - me.lessonsDone)} remaining
          </p>
        </div>
        <span className="rounded-xl bg-indigo-50 px-3.5 py-2 text-sm font-bold text-indigo-700">
          {avg}% Ready
        </span>
      </div>

      <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {SKILL_LABELS.map(({ key, label }) => (
          <div key={key} className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex justify-between text-xs font-semibold text-slate-800">
              <span>{label}</span>
              <span className="text-indigo-700">{me.skills[key]}%</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full ${
                  me.skills[key] >= 75 ? "bg-teal-500" : me.skills[key] >= 45 ? "bg-indigo-500" : "bg-amber-500"
                }`}
                style={{ width: `${me.skills[key]}%` }}
              />
            </div>
          </div>
        ))}
      </section>

      {me.notes && (
        <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-4 text-xs text-teal-900">
          <p className="font-bold uppercase tracking-wider text-[10px]">Instructor Feedback</p>
          <p className="mt-1">{me.notes}</p>
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-bold text-slate-900">My Attendance History</h2>
        <ul className="mt-3 divide-y divide-slate-100 text-xs">
          {myAttendance.length === 0 ? (
            <li className="py-6 text-center text-slate-400">No attendance recorded yet.</li>
          ) : myAttendance.map((a) => (
            <li key={a.id} className="flex items-start justify-between gap-2 py-2.5">
              <div>
                <p className="font-semibold text-slate-900">{formatDateShort(a.date)} • {a.instructor}</p>
                <p className="text-[11px] text-slate-500">{a.feedback || "No feedback notes"}</p>
              </div>
              <StatusPill label={a.status} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

