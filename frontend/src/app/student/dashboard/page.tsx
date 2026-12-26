"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  Calendar,
  CreditCard,
  FileBadge,
  GraduationCap,
  TrendingUp,
} from "lucide-react";
import { useOwnerStore } from "@/components/owner/OwnerStoreProvider";
import { StatusPill } from "@/components/owner/StatusPill";
import { getMockSession } from "@/services/auth.service";
import {
  formatDateShort,
  formatINR,
  formatTime12h,
  getSkillAverage,
} from "@/services/owner-mock.service";

export default function StudentDashboardPage() {
  const { students, instructors, lessons, licences, testAttempts, getStudentBalance } =
    useOwnerStore();
  const session = typeof window !== "undefined" ? getMockSession() : null;
  const me = useMemo(
    () =>
      students.find(
        (s) =>
          s.email.toLowerCase() === (session?.email ?? "").toLowerCase() ||
          s.name.toLowerCase() === (session?.fullName ?? "").toLowerCase()
      ) ?? students[0],
    [students, session]
  );

  if (!me) return null;

  const bal = getStudentBalance(me.id);
  const myLessons = lessons
    .filter((l) => l.studentId === me.id)
    .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));
  const upcoming = myLessons.filter((l) => l.status === "Scheduled" || l.status === "In Progress");
  const myLicence = licences.find((l) => l.studentId === me.id);
  const myAttempts = testAttempts.filter((a) => a.studentId === me.id);
  const instructor = instructors.find((i) => i.id === me.instructorId);
  const pct = Math.min(100, Math.round((me.lessonsDone / Math.max(me.lessonsTotal, 1)) * 100));

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
              {me.course}
            </p>
            <h1 className="mt-1 text-xl font-bold text-slate-900">
              Welcome back, {me.name}
            </h1>
            <p className="mt-0.5 text-xs text-slate-500">
              Instructor: <strong className="text-slate-700">{instructor?.name ?? "To be assigned"}</strong> • Completed {me.lessonsDone} of {me.lessonsTotal} lessons
            </p>
          </div>
          <Link
            href="/student/lessons"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Calendar className="h-3.5 w-3.5" /> Book Lesson
          </Link>
        </div>

        <div className="mt-4">
          <div className="flex justify-between text-xs font-semibold text-slate-600">
            <span>Course Completion</span>
            <span className="text-teal-700">{pct}% ({Math.max(0, me.lessonsTotal - me.lessonsDone)} remaining)</span>
          </div>
          <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-teal-500 transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/student/progress" className="rounded-xl border border-slate-200 bg-white p-4 hover:border-indigo-200">
          <TrendingUp className="h-4 w-4 text-indigo-600" />
          <p className="mt-2 text-2xl font-bold text-slate-900">{getSkillAverage(me.skills)}%</p>
          <p className="text-xs text-slate-500">Avg Driving Skill Score</p>
        </Link>
        <Link href="/student/payments" className="rounded-xl border border-slate-200 bg-white p-4 hover:border-indigo-200">
          <CreditCard className="h-4 w-4 text-amber-600" />
          <p className={`mt-2 text-2xl font-bold ${bal.pendingBalance > 0 ? "text-rose-600" : "text-teal-700"}`}>
            {formatINR(bal.pendingBalance)}
          </p>
          <p className="text-xs text-slate-500">Pending Fee Balance</p>
        </Link>
        <Link href="/student/licence" className="rounded-xl border border-slate-200 bg-white p-4 hover:border-indigo-200">
          <FileBadge className="h-4 w-4 text-blue-600" />
          <p className="mt-2 text-base font-bold text-slate-900">{myLicence?.status ?? "Not Applied"}</p>
          <p className="text-xs text-slate-500">Licence Application Status</p>
        </Link>
        <Link href="/student/practice-tests" className="rounded-xl border border-slate-200 bg-white p-4 hover:border-indigo-200">
          <GraduationCap className="h-4 w-4 text-teal-600" />
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {myAttempts[0] ? `${myAttempts[0].percent}%` : "—"}
          </p>
          <p className="text-xs text-slate-500">Latest Practice Test</p>
        </Link>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Upcoming Lessons</h2>
          <Link href="/student/lessons" className="text-xs font-semibold text-indigo-700 hover:underline">
            View All / Book
          </Link>
        </div>
        <ul className="mt-3 divide-y divide-slate-100 text-xs">
          {upcoming.length === 0 ? (
            <li className="py-6 text-center text-slate-400">No upcoming lessons booked. Schedule your next slot!</li>
          ) : upcoming.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div>
                <p className="font-semibold text-slate-900">
                  {formatDateShort(l.date)} • {formatTime12h(l.startTime)} ({l.durationMin}m)
                </p>
                <p className="text-[11px] text-slate-500">
                  {l.instructor} • {l.vehicle} • Pick-up: {l.pickup}
                </p>
              </div>
              <StatusPill label={l.status} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

