import React from "react";

const STYLES: Record<string, string> = {
  // General / Students
  Active: "bg-teal-50 text-teal-700 ring-teal-200",
  Completed: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  "Pending Docs": "bg-amber-50 text-amber-700 ring-amber-200",
  "Pending Admission": "bg-violet-50 text-violet-700 ring-violet-200",
  Inactive: "bg-slate-100 text-slate-600 ring-slate-200",

  // Lessons & Schedule
  Scheduled: "bg-blue-50 text-blue-700 ring-blue-200",
  "In Progress": "bg-indigo-50 text-indigo-700 ring-indigo-200",
  Cancelled: "bg-rose-50 text-rose-700 ring-rose-200",

  // Fleet & Instructors
  Available: "bg-teal-50 text-teal-700 ring-teal-200",
  "In Lesson": "bg-indigo-50 text-indigo-700 ring-indigo-200",
  Maintenance: "bg-amber-50 text-amber-700 ring-amber-200",
  "On Shift": "bg-teal-50 text-teal-700 ring-teal-200",
  "Off Duty": "bg-slate-100 text-slate-600 ring-slate-200",
  "On Leave": "bg-amber-50 text-amber-700 ring-amber-200",

  // Payments
  Paid: "bg-teal-50 text-teal-700 ring-teal-200",
  "Part Paid": "bg-amber-50 text-amber-700 ring-amber-200",
  Pending: "bg-rose-50 text-rose-700 ring-rose-200",

  // Inquiries
  New: "bg-blue-50 text-blue-700 ring-blue-200",
  Contacted: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  "Follow-up": "bg-amber-50 text-amber-700 ring-amber-200",
  "Admission Interested": "bg-violet-50 text-violet-700 ring-violet-200",
  "Trial Booked": "bg-indigo-50 text-indigo-700 ring-indigo-200",
  Converted: "bg-teal-50 text-teal-700 ring-teal-200",
  Lost: "bg-slate-100 text-slate-500 ring-slate-200",

  // Attendance
  Present: "bg-teal-50 text-teal-700 ring-teal-200",
  Absent: "bg-rose-50 text-rose-700 ring-rose-200",
  Late: "bg-amber-50 text-amber-700 ring-amber-200",

  // Licences
  "Not Applied": "bg-slate-100 text-slate-600 ring-slate-200",
  Applied: "bg-blue-50 text-blue-700 ring-blue-200",
  "Test Scheduled": "bg-indigo-50 text-indigo-700 ring-indigo-200",
  Approved: "bg-teal-50 text-teal-700 ring-teal-200",
  Rejected: "bg-rose-50 text-rose-700 ring-rose-200",
  "LL Active": "bg-blue-50 text-blue-700 ring-blue-200",
  "Test Eligible": "bg-indigo-50 text-indigo-700 ring-indigo-200",
  "DL Issued": "bg-teal-50 text-teal-700 ring-teal-200",

  // Priorities
  High: "bg-rose-50 text-rose-700 ring-rose-200",
  Medium: "bg-amber-50 text-amber-700 ring-amber-200",
  Low: "bg-slate-100 text-slate-600 ring-slate-200",
};

export function StatusPill({
  label,
  className = "",
}: {
  label: string;
  className?: string;
}) {
  const tone = STYLES[label] ?? "bg-slate-100 text-slate-600 ring-slate-200";
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${tone} ${className}`}
    >
      {label}
    </span>
  );
}
