"use client";

import React, { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3 } from "lucide-react";
import { formatINR } from "@/services/owner-mock.service";
import { useOwnerStore } from "./OwnerStoreProvider";

type DateRange = "3M" | "6M" | "12M";

const DONUT_COLORS = ["#172B4D", "#3978E8", "#17AFA0", "#F59E0B", "#64748B", "#94A3B8"];
const PAY_STATUS_COLORS: Record<string, string> = {
  Completed: "#16A34A",
  Paid: "#16A34A",
  Partial: "#F59E0B",
  Pending: "#F59E0B",
  Overdue: "#EF4444",
  Failed: "#EF4444",
  Refunded: "#64748B",
};

const tooltipBox: React.CSSProperties = {
  backgroundColor: "#FFFFFF",
  border: "1px solid #E8EDF4",
  borderRadius: "10px",
  fontSize: "12px",
  color: "#172B4D",
  boxShadow: "0 12px 28px -12px rgba(23,43,77,0.18)",
};

function EmptyChart({ message }: { message: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[#E8EDF4] bg-[#F5F7FB]/70 px-4 text-center">
      <BarChart3 className="h-5 w-5 text-slate-400" />
      <p className="text-xs text-[#64748B]">{message}</p>
    </div>
  );
}

export const AnalyticsChartsSection = React.memo(function AnalyticsChartsSection() {
  const { monthlySeries, students, payments } = useOwnerStore();
  const [range, setRange] = useState<DateRange>("6M");

  const filteredSeries = useMemo(() => {
    const count = range === "3M" ? 3 : range === "6M" ? 6 : 12;
    return monthlySeries.slice(-count);
  }, [monthlySeries, range]);

  const courseMix = useMemo(() => {
    const counts = new Map<string, number>();
    students.forEach((s) => {
      const label = s.course || "Unassigned";
      counts.set(label, (counts.get(label) ?? 0) + 1);
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, value], idx) => ({
        name,
        value,
        color: DONUT_COLORS[idx % DONUT_COLORS.length],
      }));
  }, [students]);

  const paymentStatusMix = useMemo(() => {
    const map = new Map<string, { count: number; amount: number }>();
    payments.forEach((p) => {
      const status = p.status || "Pending";
      const prev = map.get(status) ?? { count: 0, amount: 0 };
      map.set(status, {
        count: prev.count + 1,
        amount:
          prev.amount +
          (Number(p.schoolFee) || 0) +
          (Number(p.gstAmount) || 0) +
          (Number(p.govtFee) || 0),
      });
    });
    return Array.from(map.entries()).map(([name, info]) => ({
      name,
      value: info.count,
      amount: info.amount,
      color: PAY_STATUS_COLORS[name] ?? "#3978E8",
    }));
  }, [payments]);

  const totalRev = filteredSeries.reduce((s, p) => s + p.schoolFees, 0);
  const totalEnrolled = filteredSeries.reduce((s, p) => s + p.enrollments, 0);

  return (
    <section className="space-y-3" aria-label="Analytics and trends">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
            Analytics &amp; Performance
          </h2>
        </div>

        <div
          role="group"
          aria-label="Chart date range"
          className="inline-flex rounded-lg border border-[#E8EDF4] bg-white p-0.5 text-[11px] shadow-[0_1px_2px_rgba(23,43,77,0.04)]"
        >
          {(["3M", "6M", "12M"] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setRange(opt)}
              aria-pressed={range === opt}
              className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition-all duration-150 ${
                range === opt
                  ? "bg-[#3978E8] text-white shadow-2xs"
                  : "text-[#64748B] hover:bg-[#F5F7FB] hover:text-[#172B4D]"
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Revenue Overview */}
        <div className="rounded-2xl border border-[#E8EDF4] bg-white p-5 shadow-[0_1px_3px_rgba(23,43,77,0.04)] transition-shadow duration-200 hover:shadow-[0_8px_24px_-12px_rgba(23,43,77,0.12)] lg:col-span-6">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#172B4D]">Revenue Overview</h3>
              <p className="mt-0.5 text-[11px] text-[#64748B]">
                <span className="font-semibold text-[#172B4D] tabular-nums">
                  {formatINR(totalRev * 1000)}
                </span>{" "}
                in selected range ({range}) • Govt fees separated
              </p>
            </div>
            <div className="flex items-center gap-3 text-[10px] font-medium text-[#64748B]">
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#3978E8]" /> School
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#BBD3FA]" /> Govt
              </span>
            </div>
          </div>
          <div className="mt-4 h-56 w-full">
            {filteredSeries.length === 0 ? (
              <EmptyChart message="No completed payment history recorded yet for this range." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={filteredSeries} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E8EDF4" vertical={false} />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 11 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 11 }} tickFormatter={(v) => `₹${v}k`} />
                  <Tooltip
                    cursor={{ fill: "#F5F7FB" }}
                    contentStyle={tooltipBox}
                    formatter={(v, name) => [
                      formatINR(Number(v) * 1000),
                      name === "schoolFees" ? "School Fees" : "Govt / RTO Fees",
                    ]}
                  />
                  <Bar dataKey="schoolFees" stackId="a" fill="#3978E8" radius={[0, 0, 3, 3]} maxBarSize={28} animationDuration={250} />
                  <Bar dataKey="govtFees" stackId="a" fill="#BBD3FA" radius={[5, 5, 0, 0]} maxBarSize={28} animationDuration={250} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Payment Activity Trend (real backend payment_count / enrollments) */}
        <div className="rounded-2xl border border-[#E8EDF4] bg-white p-5 shadow-[0_1px_3px_rgba(23,43,77,0.04)] transition-shadow duration-200 hover:shadow-[0_8px_24px_-12px_rgba(23,43,77,0.12)] lg:col-span-6">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#172B4D]">Payment &amp; Enrollment Activity</h3>
              <p className="mt-0.5 text-[11px] text-[#64748B]">
                <span className="font-semibold text-[#172B4D] tabular-nums">{totalEnrolled}</span>{" "}
                recorded entries across last {range}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#17AFA0]/10 px-2 py-0.5 text-[10px] font-semibold text-[#0F766E]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#17AFA0]" /> Trend
            </span>
          </div>
          <div className="mt-4 h-56 w-full">
            {filteredSeries.length === 0 ? (
              <EmptyChart message="No trend entries recorded yet for this range." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={filteredSeries} margin={{ top: 8, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="dsTealArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#17AFA0" stopOpacity={0.22} />
                      <stop offset="100%" stopColor="#17AFA0" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E8EDF4" vertical={false} />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 11 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 11 }} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipBox} formatter={(v) => [`${v}`, "Entries"]} />
                  <Area
                    type="monotone"
                    dataKey="enrollments"
                    stroke="#17AFA0"
                    strokeWidth={2.5}
                    fill="url(#dsTealArea)"
                    dot={{ r: 3.5, fill: "#FFFFFF", stroke: "#17AFA0", strokeWidth: 2 }}
                    activeDot={{ r: 5, fill: "#17AFA0" }}
                    animationDuration={250}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Course Distribution */}
        <div className="rounded-2xl border border-[#E8EDF4] bg-white p-5 shadow-[0_1px_3px_rgba(23,43,77,0.04)] transition-shadow duration-200 hover:shadow-[0_8px_24px_-12px_rgba(23,43,77,0.12)] lg:col-span-6">
          <div>
            <h3 className="text-sm font-semibold text-[#172B4D]">Course Distribution</h3>
            <p className="mt-0.5 text-[11px] text-[#64748B]">
              {students.length} enrolled learner{students.length === 1 ? "" : "s"} by course
            </p>
          </div>
          {courseMix.length === 0 ? (
            <div className="mt-4 h-44">
              <EmptyChart message="Add students and enroll them in courses to view distribution." />
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={courseMix}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={46}
                      outerRadius={70}
                      paddingAngle={3}
                      strokeWidth={0}
                      animationDuration={250}
                    >
                      {courseMix.map((c) => (
                        <Cell key={c.name} fill={c.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipBox} formatter={(v) => [`${v} student${Number(v) === 1 ? "" : "s"}`, "Enrolled"]} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="space-y-2">
                {courseMix.map((c) => (
                  <li key={c.name} className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex min-w-0 items-center gap-2 text-[#172B4D]">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: c.color }} />
                      <span className="truncate font-medium">{c.name}</span>
                    </span>
                    <span className="shrink-0 rounded-md bg-[#F5F7FB] px-2 py-0.5 text-[11px] font-semibold text-[#172B4D] tabular-nums">
                      {c.value}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Payment Status Distribution */}
        <div className="rounded-2xl border border-[#E8EDF4] bg-white p-5 shadow-[0_1px_3px_rgba(23,43,77,0.04)] transition-shadow duration-200 hover:shadow-[0_8px_24px_-12px_rgba(23,43,77,0.12)] lg:col-span-6">
          <div>
            <h3 className="text-sm font-semibold text-[#172B4D]">Payment Status Distribution</h3>
            <p className="mt-0.5 text-[11px] text-[#64748B]">
              {payments.length} payment record{payments.length === 1 ? "" : "s"} from live ledger
            </p>
          </div>
          {paymentStatusMix.length === 0 ? (
            <div className="mt-4 h-44">
              <EmptyChart message="Record payments to monitor collection statuses." />
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={paymentStatusMix}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={46}
                      outerRadius={70}
                      paddingAngle={3}
                      strokeWidth={0}
                      animationDuration={250}
                    >
                      {paymentStatusMix.map((item) => (
                        <Cell key={item.name} fill={item.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={tooltipBox}
                      formatter={(v, _name, item) => [
                        `${v} txn (${formatINR(item?.payload?.amount ?? 0)})`,
                        item?.payload?.name ?? "Status",
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="space-y-2">
                {paymentStatusMix.map((item) => (
                  <li key={item.name} className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex min-w-0 items-center gap-2 text-[#172B4D]">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                      <span className="truncate font-medium">{item.name}</span>
                    </span>
                    <span className="shrink-0 text-[11px] font-semibold text-[#64748B] tabular-nums">
                      {item.value} • <span className="text-[#172B4D]">{formatINR(item.amount)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  );
});
