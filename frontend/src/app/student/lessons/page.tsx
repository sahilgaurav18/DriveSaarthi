"use client";

import React, { useMemo, useState } from "react";
import { AlertCircle, Plus } from "lucide-react";
import { useOwnerStore } from "@/components/owner/OwnerStoreProvider";
import { StatusPill } from "@/components/owner/StatusPill";
import { getMockSession } from "@/services/auth.service";
import {
  formatDateShort,
  formatTime12h,
  getTomorrowISO,
} from "@/services/owner-mock.service";

const inputCls =
  "mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none focus:border-indigo-500";

export default function StudentLessonsPage() {
  const { students, instructors, vehicles, courses, lessons, addLesson, cancelLesson } =
    useOwnerStore();
  const session = typeof window !== "undefined" ? getMockSession() : null;
  const me = useMemo(
    () =>
      students.find((s) => s.email.toLowerCase() === (session?.email ?? "").toLowerCase()) ??
      students[0],
    [students, session]
  );

  const [date, setDate] = useState(getTomorrowISO());
  const [startTime, setStartTime] = useState("10:00");
  const [instructorId, setInstructorId] = useState(
    me?.instructorId ?? instructors[0]?.id ?? ""
  );
  const [vehicleId, setVehicleId] = useState(
    vehicles.find((v) => v.status !== "Maintenance")?.id ?? vehicles[0]?.id ?? ""
  );
  const [pickup, setPickup] = useState(me?.address || "School Gate");
  const [error, setError] = useState<string | null>(null);

  if (!me) return null;

  const myLessons = lessons
    .filter((l) => l.studentId === me.id)
    .sort((a, b) => `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`));
  const myCourse = courses.find((c) => c.id === me.courseId) ?? courses[0];

  const handleBook = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const ins = instructors.find((i) => i.id === instructorId);
    const veh = vehicles.find((v) => v.id === vehicleId);
    if (!ins || !veh) return setError("Please choose an instructor and vehicle.");
    const res = addLesson({
      date,
      startTime,
      durationMin: myCourse?.lessonDurationMin ?? 45,
      studentId: me.id,
      student: me.name,
      instructorId: ins.id,
      instructor: ins.name,
      vehicleId: veh.id,
      vehicle: veh.reg,
      courseId: me.courseId,
      course: me.course,
      pickup: pickup || "School Gate",
      status: "Scheduled",
    });
    if (!res.ok) setError(res.error ?? "Slot unavailable.");
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-bold text-slate-900">My Lessons &amp; Booking</h1>
        <p className="text-xs text-slate-500">
          Book conflict-free slots within school operating hours or cancel upcoming bookings.
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-bold text-slate-900">Book a New Lesson</h2>
        {error && (
          <p className="mt-3 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0" /> {error}
          </p>
        )}
        <form onSubmit={handleBook} className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div><label className="text-[11px] font-semibold text-slate-600">Date</label><input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div><label className="text-[11px] font-semibold text-slate-600">Time</label><input type="time" className={inputCls} value={startTime} onChange={(e) => setStartTime(e.target.value)} /></div>
          <div><label className="text-[11px] font-semibold text-slate-600">Instructor</label><select className={inputCls} value={instructorId} onChange={(e) => setInstructorId(e.target.value)}>{instructors.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></div>
          <div><label className="text-[11px] font-semibold text-slate-600">Vehicle</label><select className={inputCls} value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>{vehicles.filter((v) => v.status !== "Maintenance").map((v) => <option key={v.id} value={v.id}>{v.reg} ({v.type})</option>)}</select></div>
          <div className="flex items-end"><button type="submit" className="inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1 rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-indigo-700"><Plus className="h-3.5 w-3.5" /> Book Slot</button></div>
        </form>
        <div className="mt-2.5 max-w-md">
          <label className="text-[11px] font-semibold text-slate-600">Pick-up Point</label>
          <input className={inputCls} value={pickup} onChange={(e) => setPickup(e.target.value)} />
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-bold text-slate-900">My Lesson History ({myLessons.length})</h2>
        <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead className="bg-slate-50 text-[10px] font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-3.5 py-2.5">Date &amp; Time</th>
                <th className="px-3.5 py-2.5">Instructor</th>
                <th className="px-3.5 py-2.5">Vehicle</th>
                <th className="px-3.5 py-2.5">Status</th>
                <th className="px-3.5 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {myLessons.map((l) => (
                <tr key={l.id}>
                  <td className="px-3.5 py-2.5 font-semibold text-slate-900">{formatDateShort(l.date)} • {formatTime12h(l.startTime)}</td>
                  <td className="px-3.5 py-2.5 text-slate-700">{l.instructor}</td>
                  <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-600">{l.vehicle}</td>
                  <td className="px-3.5 py-2.5"><StatusPill label={l.status} /></td>
                  <td className="px-3.5 py-2.5 text-right">
                    {l.status === "Scheduled" && (
                      <button type="button" onClick={() => cancelLesson(l.id)} className="cursor-pointer rounded border border-rose-200 px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50">
                        Cancel
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

