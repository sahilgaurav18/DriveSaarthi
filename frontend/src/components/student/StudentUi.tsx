"use client";

import React from "react";
import Link from "next/link";
import { LucideIcon, RefreshCw } from "lucide-react";
import { StudentEnrollmentDisplayStatus } from "@/types/api";

export function formatINR(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return "₹0";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

export function formatShortDate(value: string | null | undefined): string {
  if (!value) return "Not scheduled";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "Not scheduled";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatTimeOnly(value: string | null | undefined): string {
  if (!value) return "--";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatRelativeTime(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return formatShortDate(value);
}

export function formatCategoryLabel(category: string | null | undefined): string {
  if (!category) return "Driving Course";
  return category
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

const ENROLLMENT_STATUS_META: Record<
  StudentEnrollmentDisplayStatus,
  { label: string; cls: string; dot: string }
> = {
  pending_payment: {
    label: "Pending Payment",
    cls: "bg-amber-50 text-amber-700 ring-amber-200",
    dot: "bg-amber-500",
  },
  enrollment_pending: {
    label: "Enrollment Pending",
    cls: "bg-sky-50 text-sky-700 ring-sky-200",
    dot: "bg-sky-500",
  },
  active: {
    label: "Active",
    cls: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    dot: "bg-emerald-500",
  },
  in_progress: {
    label: "In Progress",
    cls: "bg-blue-50 text-blue-700 ring-blue-200",
    dot: "bg-blue-500",
  },
  completed: {
    label: "Completed",
    cls: "bg-teal-50 text-teal-700 ring-teal-200",
    dot: "bg-teal-500",
  },
  cancelled: {
    label: "Cancelled",
    cls: "bg-rose-50 text-rose-700 ring-rose-200",
    dot: "bg-rose-500",
  },
};

export function EnrollmentStatusBadge({
  status,
}: {
  status: StudentEnrollmentDisplayStatus;
}) {
  const meta = ENROLLMENT_STATUS_META[status] ?? ENROLLMENT_STATUS_META.enrollment_pending;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${meta.cls}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
      {meta.label}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: string }) {
  const key = status.toLowerCase();
  const cls =
    key === "paid" || key === "completed" || key === "verified" || key === "waived"
      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
      : key === "partially_paid" || key === "issued" || key === "pending"
        ? "bg-amber-50 text-amber-700 ring-amber-200"
        : key === "overdue" || key === "failed" || key === "cancelled"
          ? "bg-rose-50 text-rose-700 ring-rose-200"
          : "bg-slate-100 text-slate-700 ring-slate-200";
  const label = key
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${cls}`}
    >
      {label}
    </span>
  );
}

export function BookingStatusBadge({ status }: { status: string }) {
  const key = status.toLowerCase();
  const cls =
    key === "completed"
      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
      : key === "confirmed" || key === "in_progress"
        ? "bg-blue-50 text-blue-700 ring-blue-200"
        : key === "scheduled"
          ? "bg-sky-50 text-sky-700 ring-sky-200"
          : key === "no_show" || key === "cancelled"
            ? "bg-rose-50 text-rose-700 ring-rose-200"
            : "bg-slate-100 text-slate-700 ring-slate-200";
  const label = key
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${cls}`}
    >
      {label}
    </span>
  );
}

export function StudentPageHeader({
  eyebrow,
  title,
  description,
  actions,
  onRefresh,
  refreshing,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow ? (
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#176b87]">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="mt-0.5 font-[family-name:var(--font-heading)] text-2xl font-bold tracking-tight text-[#101D32] sm:text-[26px]">
          {title}
        </h1>
        {description ? (
          <p className="mt-1 max-w-2xl text-sm text-slate-500">{description}</p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {onRefresh ? (
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
        ) : null}
        {actions}
      </div>
    </div>
  );
}

export function EmptyStateCard({
  icon: Icon,
  title,
  description,
  actionLabel,
  actionHref,
  onAction,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#CBD5E1] bg-white px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="mt-4 text-base font-semibold text-[#101D32]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-slate-500">{description}</p>
      {actionLabel && actionHref ? (
        <Link
          href={actionHref}
          className="mt-5 inline-flex items-center rounded-xl bg-[#101D32] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#163b5e]"
        >
          {actionLabel}
        </Link>
      ) : actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 inline-flex cursor-pointer items-center rounded-xl bg-[#101D32] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#163b5e]"
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}

export function StudentLoadingSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true">
      <div className="h-28 animate-pulse rounded-2xl bg-slate-200/70" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-2xl bg-slate-200/60" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="h-72 animate-pulse rounded-2xl bg-slate-200/60 lg:col-span-2" />
        <div className="h-72 animate-pulse rounded-2xl bg-slate-200/60" />
      </div>
    </div>
  );
}

export function StudentCard({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-[#E8EDF4] bg-white shadow-[0_1px_3px_rgba(23,43,77,0.04)] ${className}`}
    >
      {children}
    </div>
  );
}
