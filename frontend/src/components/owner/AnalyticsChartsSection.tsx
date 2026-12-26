"use client";

import React, { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useOwnerStore } from "./OwnerStoreProvider";

type DateRange = "3M" | "6M" | "12M";

const DONUT_COLORS = ["#312E81", "#4F46E5", "#0D9488", "#94A3B8"];

const tooltipBox = {
  backgroundColor: "#FFFFFF",
  border: "1px solid #E2E8F0",
  borderRadius: "10px",
  fontSize: "12px",
  boxShadow: "0 10px 24px -10px rgba(15,23,42,0.16)",
};

export function AnalyticsChartsSection() {
  const { monthlySeries, students } = useOwnerStore();
  const [range, setRange] = useState<DateRange>("6M");

  const filteredSeries = useMemo(() => {
    const count = range === "3M" ? 3 : range === "6M" ? 6 : 12;
    return monthlySeries.slice(-count);
  }, [monthlySeries, range]);

  const courseMix = useMemo(() => {
    const counts = new Map<string, number>();
    students.forEach((s) => {
      counts.set(s.course, (counts.get(s.course) ?? 0) + 1);
    });
    return Array.from(counts.entries()).map(([name, value], idx) => ({
      name,
      value,
      color: DONUT_COLORS[idx % DONUT_COLORS.length],
    }));
  }, [students]);

  const totalRev = filteredSeries.reduce((s, p) => s + p.schoolFees, 0);
  const totalEnrolled = filteredSeries.reduce((s, p) => s + p.enrollments, 0);

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Analytics &amp; Trends
        </p>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] shadow-2xs">
          {(["3M", "6M", "12M"] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setRange(opt)}
              className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition-colors ${
                range === opt
                  ? "bg-indigo-50 text-indigo-700"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Monthly Revenue Chart */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:col-span-5">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Monthly Revenue</h2>
              <p className="text-[11px] text-slate-500">
                School fees: ₹{totalRev}k ({range}) • Govt fees separate
              </p>
            </div>
          </div>
          <div className="mt-3 h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={filteredSeries} margin={{ top: 8, right: 4, left: -22, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 11 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 11 }} tickFormatter={(v) => `₹${v}k`} />
                <Tooltip
                  cursor={{ fill: "#F8FAFC" }}
                  contentStyle={tooltipBox}
                  formatter={(v, name) => [
                    `₹${v}k`,
                    name === "schoolFees" ? "School Fees" : "Govt / RTO Fees",
                  ]}
                />
                <Bar dataKey="schoolFees" stackId="a" fill="#4F46E5" radius={[0, 0, 3, 3]} maxBarSize={24} animationDuration={500} />
                <Bar dataKey="govtFees" stackId="a" fill="#C7D2FE" radius={[4, 4, 0, 0]} maxBarSize={24} animationDuration={500} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Student Enrollment Chart */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:col-span-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Student Enrollment</h2>
            <p className="text-[11px] text-slate-500">
              {totalEnrolled} new learners in last {range}
            </p>
          </div>
          <div className="mt-3 h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={filteredSeries} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 11 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 11 }} />
                <Tooltip contentStyle={tooltipBox} formatter={(v) => [`${v}`, "Enrollments"]} />
                <Line
                  type="monotone"
                  dataKey="enrollments"
                  stroke="#0D9488"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: "#FFFFFF", stroke: "#0D9488", strokeWidth: 2 }}
                  activeDot={{ r: 5, fill: "#0D9488" }}
                  animationDuration={500}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Course Distribution Chart */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:col-span-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Course Distribution</h2>
            <p className="text-[11px] text-slate-500">Live from current student list</p>
          </div>
          <div className="mt-2 h-36 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={courseMix}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={40}
                  outerRadius={60}
                  paddingAngle={3}
                  strokeWidth={0}
                  animationDuration={500}
                >
                  {courseMix.map((c) => (
                    <Cell key={c.name} fill={c.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipBox} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="mt-1 space-y-1">
            {courseMix.map((c) => (
              <li key={c.name} className="flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1.5 text-slate-700">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c.color }} />
                  <span className="truncate">{c.name}</span>
                </span>
                <span className="font-semibold text-slate-500 tabular-nums">{c.value}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

