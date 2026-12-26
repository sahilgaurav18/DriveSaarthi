"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CalendarPlus,
  Car,
  CreditCard,
  IndianRupee,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { AnalyticsChartsSection } from "@/components/owner/AnalyticsChartsSection";
import { AnimatedCounter } from "@/components/owner/AnimatedCounter";
import { LessonScheduleTable } from "@/components/owner/LessonScheduleTable";
import { LiveFleetCard } from "@/components/owner/LiveFleetCard";
import { useOwnerStore } from "@/components/owner/OwnerStoreProvider";
import { RecentActivityCard } from "@/components/owner/RecentActivityCard";
import { SmartActionCenter } from "@/components/owner/SmartActionCenter";
import { formatINR } from "@/services/owner-mock.service";
import { QuickActionKind } from "@/types/owner";

export default function OwnerDashboardPage() {
  const {
    students,
    instructors,
    vehicles,
    monthlySeries,
    getStudentBalance,
    openQuickAction,
  } = useOwnerStore();

  const activeStudentsCount = students.filter((s) => s.status === "Active").length;
  const availableVehiclesCount = vehicles.filter((v) => v.status === "Available").length;
  const currentRev = Math.round((monthlySeries[monthlySeries.length - 1]?.schoolFees ?? 482) * 1000);
  const totalPendingFees = students.reduce(
    (sum, s) => sum + getStudentBalance(s.id).pendingBalance,
    0
  );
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
    href: string;
  }> = [
    {
      label: "Total Students",
      value: students.length,
      trend: `${students.filter((s) => s.status === "Completed").length} completed`,
      trendCls: "bg-indigo-50 text-indigo-700",
      icon: Users,
      iconCls: "bg-indigo-50 text-indigo-600",
      href: "/owner/students",
    },
    {
      label: "Active Students",
      value: activeStudentsCount,
      trend: `${Math.round((activeStudentsCount / Math.max(students.length, 1)) * 100)}% of roster`,
      trendCls: "bg-teal-50 text-teal-700",
      icon: UserCheck,
      iconCls: "bg-teal-50 text-teal-600",
      href: "/owner/students",
    },
    {
      label: "Instructors",
      value: instructors.length,
      trend: `${instructors.filter((i) => i.status === "On Shift" || i.status === "Available").length} available`,
      trendCls: "bg-blue-50 text-blue-700",
      icon: UserCheck,
      iconCls: "bg-blue-50 text-blue-600",
      href: "/owner/instructors",
    },
    {
      label: "Available Vehicles",
      value: availableVehiclesCount,
      suffix: ` / ${vehicles.length}`,
      trend: `${vehicles.filter((v) => v.status === "Maintenance").length} maintenance`,
      trendCls: "bg-amber-50 text-amber-700",
      icon: Car,
      iconCls: "bg-slate-100 text-slate-700",
      href: "/owner/vehicles",
    },
    {
      label: "Monthly Revenue",
      value: currentRev,
      prefix: "₹",
      formatIN: true,
      trend: `${pendingCount} dues pending`,
      trendCls: "bg-teal-50 text-teal-700",
      icon: IndianRupee,
      iconCls: "bg-indigo-50 text-indigo-600",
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
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="space-y-5"
    >
      {/* Heading + Quick Actions */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
            Driving School Overview
          </h1>
          <p className="text-xs text-slate-500">
            All 12 modules connected — changes persist in your browser via localStorage (demo mode).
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
                className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-all active:scale-[0.98] ${
                  qa.primary
                    ? "bg-slate-900 text-white shadow-xs hover:bg-indigo-700"
                    : "border border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-700"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{qa.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Pending fees strip */}
      {totalPendingFees > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong>{formatINR(totalPendingFees)}</strong> pending across{" "}
              <strong>{pendingCount}</strong> student{pendingCount === 1 ? "" : "s"}.
            </span>
          </div>
          <Link
            href="/owner/payments"
            className="font-semibold text-amber-900 underline underline-offset-2 hover:text-indigo-700"
          >
            Review Pending Fees
          </Link>
        </div>
      )}

      {/* 5 Clickable KPI Cards */}
      <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {kpis.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              href={card.href}
              className="group rounded-xl border border-slate-200 bg-white p-4 text-left shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-all duration-150 hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">{card.label}</span>
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${card.iconCls}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
                <AnimatedCounter
                  value={card.value}
                  prefix={card.prefix}
                  suffix={card.suffix}
                  formatIN={card.formatIN}
                />
              </p>
              <span className={`mt-2 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${card.trendCls}`}>
                {card.trend}
              </span>
            </Link>
          );
        })}
      </section>

      <AnalyticsChartsSection />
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
