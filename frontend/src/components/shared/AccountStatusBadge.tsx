import React from "react";
import { LoginAccountStatus, StudentAccountStatus } from "@/types/owner";

const BADGE_STYLES: Record<string, string> = {
  // Staff & Instructor login account statuses
  "Not Created": "bg-slate-100 text-slate-600 ring-slate-200",
  "Pending Activation": "bg-amber-50 text-amber-800 ring-amber-200",
  Active: "bg-teal-50 text-teal-700 ring-teal-200",
  Inactive: "bg-rose-50 text-rose-700 ring-rose-200",

  // Student admission account statuses
  "Login Not Created": "bg-slate-100 text-slate-600 ring-slate-200",
  "Signup Not Completed": "bg-blue-50 text-blue-700 ring-blue-200",
  "Verification Pending": "bg-amber-50 text-amber-800 ring-amber-200",
  "Active Account": "bg-teal-50 text-teal-700 ring-teal-200",
  "Inactive Account": "bg-rose-50 text-rose-700 ring-rose-200",
};

export function AccountStatusBadge({
  status,
}: {
  status: LoginAccountStatus | StudentAccountStatus;
}) {
  const cls = BADGE_STYLES[status] ?? "bg-slate-100 text-slate-600 ring-slate-200";
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${cls}`}
    >
      {status}
    </span>
  );
}

