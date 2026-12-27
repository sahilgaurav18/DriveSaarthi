"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ClipboardList,
  CreditCard,
  FileSignature,
  GraduationCap,
} from "lucide-react";
import { useStudentData } from "@/components/student/StudentDataProvider";
import {
  EmptyStateCard,
  EnrollmentStatusBadge,
  PaymentStatusBadge,
  StudentCard,
  StudentLoadingSkeleton,
  StudentPageHeader,
  formatCategoryLabel,
  formatDateTime,
  formatINR,
  formatShortDate,
} from "@/components/student/StudentUi";
import { StudentEnrollmentDisplayStatus } from "@/types/api";

const FILTER_TABS: Array<{ key: "all" | StudentEnrollmentDisplayStatus; label: string }> = [
  { key: "all", label: "All" },
  { key: "active", label: "Active" },
  { key: "in_progress", label: "In Progress" },
  { key: "pending_payment", label: "Pending Payment" },
  { key: "enrollment_pending", label: "Enrollment Pending" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
];

export default function StudentEnrollmentsPage() {
  const { overview, loading, refreshing, refresh } = useStudentData();
  const [filter, setFilter] = useState<"all" | StudentEnrollmentDisplayStatus>("all");

  const filtered = useMemo(() => {
    const items = overview?.enrollments ?? [];
    if (filter === "all") return items;
    return items.filter((e) => e.display_status === filter);
  }, [overview, filter]);

  if (loading && !overview) return <StudentLoadingSkeleton />;

  return (
    <div className="space-y-6">
      <StudentPageHeader
        eyebrow="Enrollments"
        title="My Enrollments"
        description="Complete record of every course enrollment, payment verification status, assigned instructor, and schedule."
        onRefresh={() => void refresh()}
        refreshing={refreshing}
        actions={
          <Link
            href="/student/course"
            className="inline-flex items-center rounded-xl bg-[#101D32] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163B5E]"
          >
            Browse Courses
          </Link>
        }
      />

      <div className="flex flex-wrap gap-2">
        {FILTER_TABS.map((tab) => {
          const count =
            tab.key === "all"
              ? (overview?.enrollments.length ?? 0)
              : (overview?.enrollments.filter((e) => e.display_status === tab.key).length ?? 0);
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                filter === tab.key
                  ? "bg-[#101D32] text-white"
                  : "border border-[#E2E8F0] bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                  filter === tab.key ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <EmptyStateCard
          icon={ClipboardList}
          title="No enrollments match this filter"
          description="Enrollments created by your school or requested from the Courses catalog will appear here automatically."
          actionLabel="Explore Courses"
          actionHref="/student/course"
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((enr) => (
            <StudentCard key={enr.id} className="overflow-hidden">
              <div className="flex flex-col gap-5 p-6 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 flex-1 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <EnrollmentStatusBadge status={enr.display_status} />
                    <PaymentStatusBadge status={enr.payment_status} />
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                      {enr.course.code} • {formatCategoryLabel(enr.course.vehicle_category)}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-[#101D32]">{enr.course.name}</h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Enrolled {formatShortDate(enr.enrolled_at)}
                      {enr.start_date ? ` • Start ${formatShortDate(enr.start_date)}` : ""}
                      {enr.target_completion_date
                        ? ` • Target ${formatShortDate(enr.target_completion_date)}`
                        : ""}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3.5 py-2.5">
                      <GraduationCap className="h-4 w-4 text-[#2563EB]" />
                      <div className="min-w-0 text-xs">
                        <p className="text-slate-400">Instructor</p>
                        <p className="truncate font-semibold text-[#101D32]">
                          {enr.instructor?.full_name || "Awaiting assignment"}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3.5 py-2.5">
                      <CreditCard className="h-4 w-4 text-[#0F766E]" />
                      <div className="min-w-0 text-xs tabular-nums">
                        <p className="text-slate-400">
                          {enr.invoice_number ? `Invoice ${enr.invoice_number}` : "Agreed Fee"}
                        </p>
                        <p className="truncate font-semibold text-[#101D32]">
                          {formatINR(enr.invoice_id ? enr.invoice_total : enr.agreed_fee)}
                          {Number(enr.balance_due) > 0
                            ? ` (Due ${formatINR(enr.balance_due)})`
                            : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3.5 py-2.5">
                      <FileSignature className="h-4 w-4 text-slate-500" />
                      <div className="min-w-0 text-xs">
                        <p className="text-slate-400">Agreement</p>
                        <p className="truncate font-semibold text-[#101D32]">
                          {enr.signed_at ? `Signed ${formatShortDate(enr.signed_at)}` : "Pending signature"}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex w-full shrink-0 flex-col gap-3 rounded-xl border border-slate-100 bg-slate-50/80 p-4 lg:w-64">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-500">Lesson Progress</span>
                    <span className="font-bold tabular-nums text-[#101D32]">
                      {enr.progress_percent}%
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#17AFA0]"
                      style={{ width: `${enr.progress_percent}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {enr.completed_lessons} completed • {enr.remaining_lessons} remaining
                  </p>
                  {enr.next_booking ? (
                    <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#176B87]">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      Next: {formatDateTime(enr.next_booking.scheduled_start)}
                    </p>
                  ) : null}
                  <div className="flex gap-2 pt-1">
                    <Link
                      href="/student/lessons"
                      className="flex-1 rounded-lg bg-[#101D32] py-1.5 text-center text-xs font-semibold text-white hover:bg-[#163B5E]"
                    >
                      Schedule
                    </Link>
                    <Link
                      href="/student/payments"
                      className="flex-1 rounded-lg border border-slate-200 bg-white py-1.5 text-center text-xs font-semibold text-[#101D32] hover:bg-slate-50"
                    >
                      Payments
                    </Link>
                  </div>
                </div>
              </div>
            </StudentCard>
          ))}
        </div>
      )}
    </div>
  );
}
