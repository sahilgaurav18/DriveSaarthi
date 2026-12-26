"use client";

import React, { useMemo, useState } from "react";
import { Check } from "lucide-react";
import { useOwnerStore } from "@/components/owner/OwnerStoreProvider";
import { StatusPill } from "@/components/owner/StatusPill";
import { getMockSession } from "@/services/auth.service";
import { formatDateShort, formatTime12h } from "@/services/owner-mock.service";
import { AttendanceStatus } from "@/types/owner";

export default function InstructorSchedulePage() {
  const { instructors, lessons, markAttendance } = useOwnerStore();
  const session = typeof window !== "undefined" ? getMockSession() : null;
  const me = useMemo(
    () =>
      instructors.find(
        (i) => i.email.toLowerCase() === (session?.email ?? "").toLowerCase()
      ) ?? instructors[0],
    [instructors, session]
  );

  const [feedbackMap, setFeedbackMap] = useState<Record<string, string>>({});
  const myLessons = useMemo(
    () =>
      lessons
        .filter((l) => l.instructorId === me?.id)
        .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`)),
    [lessons, me]
  );

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold text-slate-900">My Lesson Schedule</h1>
        <p className="text-xs text-slate-500">
          Mark attendance &amp; session notes for your assigned lessons only.
        </p>
      </div>

      <div className="space-y-3">
        {myLessons.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-white py-10 text-center text-xs text-slate-400">
            No lessons assigned to you yet.
          </div>
        ) : myLessons.map((l) => (
          <div key={l.id} className="rounded-xl border border-slate-200 bg-white p-4 text-xs shadow-2xs">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-slate-900">
                  {l.student} <span className="text-xs font-normal text-slate-500">• {l.course}</span>
                </p>
                <p className="mt-0.5 text-slate-600">
                  {formatDateShort(l.date)} • <strong className="font-mono">{formatTime12h(l.startTime)}</strong> ({l.durationMin}m) • {l.vehicle} • Pick-up: {l.pickup}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <StatusPill label={l.status} />
                {l.attendanceStatus && <StatusPill label={l.attendanceStatus} />}
              </div>
            </div>

            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                type="text"
                placeholder="Add driving feedback or note..."
                value={feedbackMap[l.id] ?? l.feedback ?? ""}
                onChange={(e) => setFeedbackMap((prev) => ({ ...prev, [l.id]: e.target.value }))}
                className="h-8 flex-1 rounded-lg border border-slate-200 bg-[#F6F7F9] px-3 text-xs outline-none focus:border-indigo-400 focus:bg-white"
              />
              <div className="flex items-center gap-1.5">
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
                    className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold ${
                      l.attendanceStatus === st
                        ? "border-teal-600 bg-teal-600 text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {l.attendanceStatus === st && <Check className="h-3 w-3" />}
                    {st}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

