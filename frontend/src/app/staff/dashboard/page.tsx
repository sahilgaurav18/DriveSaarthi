"use client";

import React from "react";
import Link from "next/link";
import {
  Calendar,
  CreditCard,
  FileBadge,
  MessageSquare,
  Users,
} from "lucide-react";
import { useOwnerStore } from "@/components/owner/OwnerStoreProvider";
import { StatusPill } from "@/components/owner/StatusPill";
import { formatINR, formatTime12h, getTodayISO } from "@/services/owner-mock.service";

export default function StaffDashboardPage() {
  const { students, inquiries, lessons, getStudentBalance, openQuickAction } = useOwnerStore();
  const today = getTodayISO();

  const todayLessons = lessons
    .filter((l) => l.date === today)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  const openInquiries = inquiries.filter(
    (i) => i.status === "New" || i.status === "Contacted" || i.status === "Follow-up"
  );
  const pendingFees = students.reduce(
    (sum, s) => sum + getStudentBalance(s.id).pendingBalance,
    0
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">Front Desk Overview</h1>
          <p className="text-xs text-slate-500">
            Daily admissions, enquiries, scheduling, receipts &amp; licence follow-ups. Owner settings are restricted.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openQuickAction("add-student")}
            className="h-8 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:border-indigo-300"
          >
            + Register Student
          </button>
          <button
            type="button"
            onClick={() => openQuickAction("record-payment")}
            className="h-8 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:border-indigo-300"
          >
            + Collect Payment
          </button>
          <button
            type="button"
            onClick={() => openQuickAction("schedule-lesson")}
            className="h-8 cursor-pointer rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            + Schedule Lesson
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/staff/students" className="rounded-xl border border-slate-200 bg-white p-4 hover:border-indigo-200">
          <Users className="h-4 w-4 text-indigo-600" />
          <p className="mt-2 text-2xl font-bold text-slate-900">{students.length}</p>
          <p className="text-xs text-slate-500">Registered Students</p>
        </Link>
        <Link href="/staff/enquiries" className="rounded-xl border border-slate-200 bg-white p-4 hover:border-indigo-200">
          <MessageSquare className="h-4 w-4 text-amber-600" />
          <p className="mt-2 text-2xl font-bold text-slate-900">{openInquiries.length}</p>
          <p className="text-xs text-slate-500">Open Enquiries</p>
        </Link>
        <Link href="/staff/bookings" className="rounded-xl border border-slate-200 bg-white p-4 hover:border-indigo-200">
          <Calendar className="h-4 w-4 text-teal-600" />
          <p className="mt-2 text-2xl font-bold text-slate-900">{todayLessons.length}</p>
          <p className="text-xs text-slate-500">Today&apos;s Lessons</p>
        </Link>
        <Link href="/staff/payments" className="rounded-xl border border-slate-200 bg-white p-4 hover:border-indigo-200">
          <CreditCard className="h-4 w-4 text-rose-600" />
          <p className="mt-2 text-2xl font-bold text-rose-600">{formatINR(pendingFees)}</p>
          <p className="text-xs text-slate-500">Pending Fee Collection</p>
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Today&apos;s Lessons</h2>
            <Link href="/staff/bookings" className="text-xs font-semibold text-indigo-700 hover:underline">Manage</Link>
          </div>
          <ul className="mt-3 divide-y divide-slate-100 text-xs">
            {todayLessons.length === 0 ? (
              <li className="py-6 text-center text-slate-400">No lessons today.</li>
            ) : todayLessons.map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-2 py-2.5">
                <div>
                  <p className="font-semibold text-slate-900">{formatTime12h(l.startTime)} • {l.student}</p>
                  <p className="text-[11px] text-slate-500">{l.instructor} • {l.vehicle}</p>
                </div>
                <StatusPill label={l.status} />
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Follow-up Queue</h2>
            <Link href="/staff/enquiries" className="text-xs font-semibold text-indigo-700 hover:underline">Open Enquiries</Link>
          </div>
          <ul className="mt-3 divide-y divide-slate-100 text-xs">
            {openInquiries.length === 0 ? (
              <li className="py-6 text-center text-slate-400">All enquiries followed up!</li>
            ) : openInquiries.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-2 py-2.5">
                <div>
                  <p className="font-semibold text-slate-900">{i.name}</p>
                  <p className="text-[11px] text-slate-500">{i.phone} • {i.courseInterest}</p>
                </div>
                <StatusPill label={i.status} />
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600 flex items-center gap-2">
        <FileBadge className="h-4 w-4 text-teal-600 shrink-0" />
        <span>
          Need to verify Learner&apos;s Licence docs or test dates? Go to{" "}
          <Link href="/staff/licences" className="font-semibold text-indigo-700 hover:underline">Licence Management</Link>.
        </span>
      </div>
    </div>
  );
}

