"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { AlertTriangle, Calendar, Car, CheckCircle2, Users } from "lucide-react";
import { useOwnerStore } from "@/components/owner/OwnerStoreProvider";
import { StatusPill } from "@/components/owner/StatusPill";
import { getMockSession } from "@/services/auth.service";
import { formatShiftLabel, formatTime12h, getTodayISO } from "@/services/owner-mock.service";

export default function InstructorDashboardPage() {
  const { instructors, students, lessons, vehicles, updateLesson } = useOwnerStore();
  const session = typeof window !== "undefined" ? getMockSession() : null;
  const me = useMemo(
    () =>
      instructors.find(
        (i) =>
          (session?.email && i.email.toLowerCase() === session.email.toLowerCase()) ||
          (session?.fullName && i.name.toLowerCase() === session.fullName.toLowerCase())
      ) ?? null,
    [instructors, session]
  );

  const today = getTodayISO();
  const myStudents = students.filter((s) => s.instructorId === me?.id);
  const myLessons = lessons.filter((l) => l.instructorId === me?.id);
  const todayLessons = myLessons
    .filter((l) => l.date === today)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  const completedLessons = myLessons.filter((l) => l.status === "Completed").length;
  const myVehicle = vehicles.find((v) => v.id === me?.assignedVehicleId);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Welcome, {me?.name ?? "Instructor"}
          </h1>
          <p className="text-xs text-slate-500">
            Shift: {me ? formatShiftLabel(me.shiftStart, me.shiftEnd) : "—"} • {me?.specialty}
          </p>
        </div>
        {me && <StatusPill label={me.status} />}
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/instructor/students" className="rounded-xl border border-slate-200 bg-white p-4 hover:border-indigo-200">
          <Users className="h-4 w-4 text-indigo-600" />
          <p className="mt-2 text-2xl font-bold text-slate-900">{myStudents.length}</p>
          <p className="text-xs text-slate-500">Assigned Students</p>
        </Link>
        <Link href="/instructor/schedule" className="rounded-xl border border-slate-200 bg-white p-4 hover:border-indigo-200">
          <Calendar className="h-4 w-4 text-blue-600" />
          <p className="mt-2 text-2xl font-bold text-slate-900">{todayLessons.length}</p>
          <p className="text-xs text-slate-500">Today&apos;s Lessons</p>
        </Link>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <CheckCircle2 className="h-4 w-4 text-teal-600" />
          <p className="mt-2 text-2xl font-bold text-teal-700">{completedLessons}</p>
          <p className="text-xs text-slate-500">Completed Lessons</p>
        </div>
        <Link href="/instructor/vehicle" className="rounded-xl border border-slate-200 bg-white p-4 hover:border-indigo-200">
          <Car className="h-4 w-4 text-slate-700" />
          <p className="mt-2 font-mono text-lg font-bold text-slate-900">{myVehicle?.reg ?? "Unassigned"}</p>
          <p className="text-xs text-slate-500">{myVehicle ? `${myVehicle.model} • ${myVehicle.status}` : "No vehicle assigned"}</p>
        </Link>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Today&apos;s Lesson Timeline</h2>
          <Link href="/instructor/schedule" className="text-xs font-semibold text-indigo-700 hover:underline">
            Full Schedule
          </Link>
        </div>

        <ul className="mt-3.5 space-y-2.5">
          {todayLessons.length === 0 ? (
            <li className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-400">
              No lessons scheduled for you today.
            </li>
          ) : todayLessons.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 text-xs">
              <div className="flex items-center gap-3">
                <span className="rounded-lg bg-blue-50 px-2.5 py-1.5 font-mono font-bold text-blue-700">
                  {formatTime12h(l.startTime)}
                </span>
                <div>
                  <p className="font-bold text-slate-900">{l.student} <span className="font-normal text-slate-500">({l.course})</span></p>
                  <p className="text-[11px] text-slate-500">Pick-up: {l.pickup} • {l.vehicle}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <StatusPill label={l.status} />
                {l.status === "Scheduled" && (
                  <button
                    type="button"
                    onClick={() => updateLesson(l.id, { status: "In Progress" })}
                    className="h-7 cursor-pointer rounded-md bg-slate-900 px-2.5 text-[11px] font-semibold text-white hover:bg-indigo-700"
                  >
                    Start
                  </button>
                )}
                {l.status === "In Progress" && (
                  <button
                    type="button"
                    onClick={() => updateLesson(l.id, { status: "Completed" })}
                    className="h-7 cursor-pointer rounded-md bg-teal-600 px-2.5 text-[11px] font-semibold text-white hover:bg-teal-700"
                  >
                    Complete
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {myVehicle && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <span>Notice any brake, clutch, tyre, or engine issue on <strong>{myVehicle.reg}</strong>?</span>
          </div>
          <Link href="/instructor/vehicle" className="font-bold underline underline-offset-2 hover:text-indigo-700">
            Report Problem
          </Link>
        </div>
      )}
    </div>
  );
}

