"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  AlertCircle,
  AlertTriangle,
  CalendarPlus,
  Car,
  CreditCard,
  IndianRupee,
  Loader2,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { AnalyticsChartsSection } from "@/components/owner/AnalyticsChartsSection";
import { AnimatedCounter } from "@/components/owner/AnimatedCounter";
import { LessonScheduleTable } from "@/components/owner/LessonScheduleTable";
import { LiveFleetCard } from "@/components/owner/LiveFleetCard";
import { useOwnerStore } from "@/components/owner/OwnerStoreProvider";
import { RecentActivityCard } from "@/components/owner/RecentActivityCard";
import { SmartActionCenter } from "@/components/owner/SmartActionCenter";
import { getStoredSession } from "@/services/auth.service";
import {
  OwnerDashboardResponseApi,
  ownerService,
} from "@/services/owner.service";
import { formatDateShort, formatINR } from "@/services/owner-mock.service";
import { QuickActionKind } from "@/types/owner";

const TX_STATUS_CLS: Record<string, string> = {
  completed: "bg-emerald-50 text-[#16A34A] ring-emerald-200/70",
  pending: "bg-amber-50 text-[#B45309] ring-amber-200/70",
  failed: "bg-rose-50 text-[#EF4444] ring-rose-200/70",
  refunded: "bg-slate-100 text-[#64748B] ring-slate-200/70",
};

function formatTodayIndian(): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date());
  } catch {
    return "";
  }
}

export default function OwnerDashboardPage() {
  const {
    dataSource,
    students,
    instructors,
    vehicles,
    monthlySeries,
    settings,
    getStudentBalance,
    openQuickAction,
  } = useOwnerStore();

  const [ownerDash, setOwnerDash] = useState<OwnerDashboardResponseApi | null>(null);
  const [dashLoading, setDashLoading] = useState(false);
  const [dashError, setDashError] = useState<string | null>(null);
  const [todayLabel, setTodayLabel] = useState("");
  const [sessionName, setSessionName] = useState("");
  const [sessionSchool, setSessionSchool] = useState("");

  useEffect(() => {
    setTodayLabel(formatTodayIndian());
    const session = getStoredSession();
    if (session) {
      setSessionName(session.fullName);
      setSessionSchool(session.hasActiveSchoolMembership ? session.schoolName : "");
    }
  }, []);

  const loadOwnerDashboard = useCallback(async () => {
    if (dataSource !== "api") return;
    setDashLoading(true);
    setDashError(null);
    try {
      const data = await ownerService.getDashboard();
      setOwnerDash(data);
    } catch (err) {
      setDashError(
        err instanceof Error
          ? err.message
          : "Unable to load owner dashboard data."
      );
    } finally {
      setDashLoading(false);
    }
  }, [dataSource]);

  useEffect(() => {
    void loadOwnerDashboard();
  }, [loadOwnerDashboard]);

  const isApi = dataSource === "api";
  const welcomeName = ownerDash?.owner.full_name || sessionName || "Welcome back";
  const welcomeSchool = ownerDash?.school.name || settings.schoolName || sessionSchool || "DriveSaarthi";

  const totalStudentsCount = isApi
    ? (ownerDash?.total_students ?? students.length)
    : students.length;
  const activeStudentsCount = isApi
    ? (ownerDash?.active_students ?? students.filter((s) => s.status === "Active").length)
    : students.filter((s) => s.status === "Active").length;
  const totalInstructorsCount = isApi
    ? (ownerDash?.total_instructors ?? instructors.length)
    : instructors.length;
  const activeInstructorsCount = isApi
    ? (ownerDash?.active_instructors ?? instructors.filter((i) => i.status === "On Shift" || i.status === "Available").length)
    : instructors.filter((i) => i.status === "On Shift" || i.status === "Available").length;
  const availableVehiclesCount = vehicles.filter((v) => v.status === "Available").length;
  const currentRev = isApi
    ? Math.round(Number(ownerDash?.monthly_revenue ?? 0))
    : Math.round((monthlySeries[monthlySeries.length - 1]?.schoolFees ?? 0) * 1000);
  const totalCollectedRev = isApi
    ? Number(ownerDash?.total_collected_revenue ?? 0)
    : 0;
  const totalPendingFees = isApi
    ? Number(ownerDash?.pending_payments_amount ?? 0)
    : students.reduce((sum, s) => sum + getStudentBalance(s.id).pendingBalance, 0);
  const pendingCount = students.filter((s) => getStudentBalance(s.id).pendingBalance > 0).length;

  const kpis: Array<{
    label: string;
    value: number;
    suffix?: string;
    prefix?: string;
    formatIN?: boolean;
    trend: string;
    trendCls: string;
    icon: React.ComponentType<{ className?: string }>;
    iconCls: string;
    accentBar: string;
    href: string;
  }> = [
    {
      label: "Total Students",
      value: totalStudentsCount,
      trend: isApi
        ? `${ownerDash?.total_bookings ?? 0} bookings logged`
        : `${students.filter((s) => s.status === "Completed").length} completed`,
      trendCls: "bg-[#3978E8]/10 text-[#3978E8]",
      icon: Users,
      iconCls: "bg-[#3978E8]/10 text-[#3978E8]",
      accentBar: "bg-[#3978E8]",
      href: "/owner/students",
    },
    {
      label: "Active Students",
      value: activeStudentsCount,
      trend: `${Math.round((activeStudentsCount / Math.max(totalStudentsCount, 1)) * 100)}% of roster`,
      trendCls: "bg-[#17AFA0]/12 text-[#0F766E]",
      icon: UserCheck,
      iconCls: "bg-[#17AFA0]/12 text-[#0F766E]",
      accentBar: "bg-[#17AFA0]",
      href: "/owner/students",
    },
    {
      label: "Total Instructors",
      value: totalInstructorsCount,
      trend: `${activeInstructorsCount} active`,
      trendCls: "bg-[#172B4D]/8 text-[#172B4D]",
      icon: UserCheck,
      iconCls: "bg-[#172B4D]/8 text-[#172B4D]",
      accentBar: "bg-[#172B4D]",
      href: "/owner/instructors",
    },
    {
      label: "Total Vehicles",
      value: vehicles.length,
      trend: `${availableVehiclesCount} available`,
      trendCls: "bg-emerald-50 text-[#16A34A]",
      icon: Car,
      iconCls: "bg-[#F5F7FB] text-[#172B4D]",
      accentBar: "bg-[#16A34A]",
      href: "/owner/vehicles",
    },
    {
      label: "Monthly Revenue",
      value: currentRev,
      prefix: "₹",
      formatIN: true,
      trend: isApi
        ? `${formatINR(totalCollectedRev)} total`
        : `${pendingCount} dues pending`,
      trendCls: "bg-[#3978E8]/10 text-[#3978E8]",
      icon: IndianRupee,
      iconCls: "bg-[#3978E8]/10 text-[#3978E8]",
      accentBar: "bg-[#3978E8]",
      href: "/owner/payments",
    },
    {
      label: "Pending Fees",
      value: Math.round(totalPendingFees),
      prefix: "₹",
      formatIN: true,
      trend: isApi
        ? `${ownerDash?.failed_payments_count ?? 0} failed txns`
        : `${pendingCount} student${pendingCount === 1 ? "" : "s"}`,
      trendCls: totalPendingFees > 0 ? "bg-amber-50 text-[#B45309]" : "bg-emerald-50 text-[#16A34A]",
      icon: Wallet,
      iconCls: totalPendingFees > 0 ? "bg-amber-50 text-[#F59E0B]" : "bg-emerald-50 text-[#16A34A]",
      accentBar: totalPendingFees > 0 ? "bg-[#F59E0B]" : "bg-[#16A34A]",
      href: "/owner/payments",
    },
  ];

  const quickActions: Array<{
    kind: QuickActionKind;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    primary?: boolean;
  }> = [
    { kind: "add-student", label: "Add Student", icon: UserPlus },
    { kind: "add-instructor", label: "Add Instructor", icon: UserCheck },
    { kind: "add-vehicle", label: "Add Vehicle", icon: Car },
    { kind: "record-payment", label: "Record Payment", icon: CreditCard },
    { kind: "schedule-lesson", label: "Schedule Lesson", icon: CalendarPlus, primary: true },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="space-y-6"
    >
      {/* Welcome Banner + Quick Actions */}
      <section className="rounded-2xl border border-[#E8EDF4] bg-white p-5 shadow-[0_1px_3px_rgba(23,43,77,0.04)] sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-[#64748B]">
              <span className="rounded-md bg-[#F5F7FB] px-2 py-0.5 font-semibold text-[#172B4D]">
                {welcomeSchool}
              </span>
              {todayLabel && <span>• {todayLabel}</span>}
            </div>
            <h1 className="mt-2 text-xl font-bold tracking-tight text-[#172B4D] sm:text-2xl">
              Good to see you, {welcomeName}
            </h1>
            <p className="mt-1 text-xs text-[#64748B]">
              {isApi
                ? "Here is your live operational overview synced directly from Supabase PostgreSQL."
                : "Local preview mode — sign in to sync with your live driving school database."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {quickActions.map((qa) => {
              const Icon = qa.icon;
              return (
                <button
                  key={qa.kind}
                  type="button"
                  onClick={() => openQuickAction(qa.kind)}
                  className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-all duration-150 active:scale-[0.98] ${
                    qa.primary
                      ? "bg-[#3978E8] text-white shadow-xs hover:bg-[#172B4D]"
                      : "border border-[#E8EDF4] bg-white text-[#172B4D] hover:border-[#3978E8]/50 hover:bg-[#F5F7FB] hover:text-[#3978E8]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{qa.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {isApi && dashError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-[#EF4444]" />
            <span>
              <strong>Owner dashboard sync error:</strong> {dashError}
            </span>
          </span>
          <button
            type="button"
            onClick={() => void loadOwnerDashboard()}
            className="h-7 cursor-pointer rounded-md border border-rose-300 bg-white px-2.5 text-[11px] font-semibold text-[#EF4444] transition-colors hover:bg-rose-100"
          >
            Retry
          </button>
        </div>
      )}

      {/* Pending fees strip */}
      {totalPendingFees > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200/80 bg-amber-50/70 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#F59E0B]" />
            <span>
              <strong className="tabular-nums">{formatINR(totalPendingFees)}</strong> pending fee balance
              {!isApi && (
                <>
                  {" "}across <strong>{pendingCount}</strong> student{pendingCount === 1 ? "" : "s"}
                </>
              )}
              .
            </span>
          </div>
          <Link
            href="/owner/payments"
            className="font-semibold text-[#172B4D] underline underline-offset-2 transition-colors hover:text-[#3978E8]"
          >
            Review Pending Fees
          </Link>
        </div>
      )}

      {/* 6 Premium KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {kpis.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              href={card.href}
              className="group relative overflow-hidden rounded-2xl border border-[#E8EDF4] bg-white p-4 text-left shadow-[0_1px_3px_rgba(23,43,77,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#3978E8]/40 hover:shadow-[0_10px_28px_-14px_rgba(23,43,77,0.18)]"
            >
              <span className={`absolute inset-x-0 top-0 h-0.5 opacity-0 transition-opacity duration-200 group-hover:opacity-100 ${card.accentBar}`} />
              <div className="flex items-start justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#64748B]">{card.label}</span>
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${card.iconCls}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2.5 text-2xl font-bold tracking-tight text-[#172B4D] tabular-nums">
                {dashLoading && !ownerDash && isApi ? (
                  <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
                ) : (
                  <AnimatedCounter
                    value={card.value}
                    prefix={card.prefix}
                    suffix={card.suffix}
                    formatIN={card.formatIN}
                  />
                )}
              </p>
              <span className={`mt-2.5 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${card.trendCls}`}>
                {card.trend}
              </span>
            </Link>
          );
        })}
      </section>

      <AnalyticsChartsSection />

      {isApi && (
        <section className="overflow-hidden rounded-2xl border border-[#E8EDF4] bg-white shadow-[0_1px_3px_rgba(23,43,77,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8EDF4] px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-[#172B4D]">Recent Transactions</h2>
              <p className="mt-0.5 text-[11px] text-[#64748B] tabular-nums">
                Verified net revenue: <span className="font-semibold text-[#172B4D]">{formatINR(Number(ownerDash?.net_revenue ?? 0))}</span> • Refunds: {formatINR(Number(ownerDash?.refunded_amount ?? 0))}
              </p>
            </div>
            <Link
              href="/owner/payments"
              className="text-xs font-semibold text-[#3978E8] transition-colors hover:text-[#172B4D] hover:underline"
            >
              View All Payments
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E8EDF4] bg-[#F5F7FB]/80 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <tr>
                  <th className="px-5 py-2.5">Receipt</th>
                  <th className="px-5 py-2.5">Student</th>
                  <th className="px-5 py-2.5">Course</th>
                  <th className="px-5 py-2.5">Mode</th>
                  <th className="px-5 py-2.5">Status</th>
                  <th className="px-5 py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EDF4]">
                {dashLoading && !ownerDash ? (
                  Array.from({ length: 3 }).map((_, idx) => (
                    <tr key={idx}>
                      <td colSpan={6} className="px-5 py-3">
                        <div className="h-4 w-full animate-pulse rounded bg-[#F5F7FB]" />
                      </td>
                    </tr>
                  ))
                ) : (ownerDash?.recent_transactions.length ?? 0) === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-[#64748B]">
                      No payment transactions recorded yet.
                    </td>
                  </tr>
                ) : (
                  ownerDash!.recent_transactions.map((tx) => (
                    <tr key={tx.id} className="transition-colors duration-150 hover:bg-[#F5F7FB]/70">
                      <td className="px-5 py-3 font-semibold text-[#172B4D]">
                        {tx.receipt_number}
                        <span className="block text-[10px] font-normal text-[#64748B]">
                          {formatDateShort(tx.paid_at.slice(0, 10))}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-[#172B4D]">{tx.student_name ?? "—"}</td>
                      <td className="px-5 py-3 text-[#64748B]">{tx.course_name ?? "General"}</td>
                      <td className="px-5 py-3 uppercase text-[#64748B]">{tx.method.replace("_", " ")}</td>
                      <td className="px-5 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold capitalize ring-1 ring-inset ${
                            TX_STATUS_CLS[tx.status] ?? "bg-slate-100 text-[#64748B] ring-slate-200"
                          }`}
                        >
                          {tx.status}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right font-semibold text-[#172B4D] tabular-nums">
                        {formatINR(Number(tx.amount))}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <LessonScheduleTable compact />

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-4">
          <SmartActionCenter />
        </div>
        <div className="xl:col-span-4">
          <LiveFleetCard />
        </div>
        <div className="xl:col-span-4">
          <RecentActivityCard />
        </div>
      </section>
    </motion.div>
  );
}
