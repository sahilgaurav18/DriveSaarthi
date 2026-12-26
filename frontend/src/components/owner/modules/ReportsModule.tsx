"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Calendar,
  Car,
  CheckCircle2,
  CreditCard,
  Download,
  IndianRupee,
  Landmark,
  Printer,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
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
import {
  exportToCsv,
  formatDateShort,
  formatINR,
} from "@/services/owner-mock.service";
import { useOwnerStore } from "../OwnerStoreProvider";
import {
  ChartViewType,
  REPORT_TOOLTIP_STYLE,
  ReportChartCard,
} from "../reports/ReportChartCard";
import { ReportDataTable, ReportTableColumn } from "../reports/ReportDataTable";
import { ReportKpiCards, ReportKpiItem } from "../reports/ReportKpiCards";

type ReportId =
  | "revenue"
  | "registrations"
  | "courses"
  | "collections"
  | "pending"
  | "instructors"
  | "vehicles"
  | "lessons";

const REPORT_TABS: Array<{
  id: ReportId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "revenue", label: "Monthly Revenue", icon: TrendingUp },
  { id: "registrations", label: "Student Registrations", icon: UserPlus },
  { id: "courses", label: "Course Enrollment", icon: BookOpen },
  { id: "collections", label: "Payment Collection", icon: CreditCard },
  { id: "pending", label: "Pending Fees", icon: Wallet },
  { id: "instructors", label: "Instructor Performance", icon: UserCheck },
  { id: "vehicles", label: "Vehicle Utilization", icon: Car },
  { id: "lessons", label: "Lesson Completion", icon: CheckCircle2 },
];

// Restrained palette consistent with Deep Navy / Indigo / Teal design system
const COLOR_PRIMARY = "#312E81"; // Deep Indigo / Navy
const COLOR_SECONDARY = "#0D9488"; // Teal
const COLOR_BLUE = "#2563EB";
const COLOR_AMBER = "#D97706";
const COLOR_ROSE = "#E11D48";
const COLOR_SLATE = "#64748B";
const PIE_COLORS = [COLOR_PRIMARY, COLOR_SECONDARY, COLOR_BLUE, COLOR_AMBER, COLOR_SLATE];

function formatCompactINR(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 100000) {
    const lakhs = value / 100000;
    return `₹${Number.isInteger(lakhs) ? lakhs : lakhs.toFixed(1)}L`;
  }
  if (abs >= 1000) {
    const thousands = value / 1000;
    return `₹${Number.isInteger(thousands) ? thousands : thousands.toFixed(0)}k`;
  }
  return `₹${Math.round(value)}`;
}

function calcDeltaPercent(current: number, previous: number): number | null {
  if (!Number.isFinite(previous) || previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}

const DEFAULT_CHART_TYPE: Record<ReportId, ChartViewType> = {
  revenue: "bar",
  registrations: "line",
  courses: "pie",
  collections: "bar",
  pending: "bar",
  instructors: "bar",
  vehicles: "bar",
  lessons: "bar",
};

const AVAILABLE_CHART_TYPES: Record<ReportId, ChartViewType[]> = {
  revenue: ["bar", "line"],
  registrations: ["bar", "line"],
  courses: ["pie", "bar"],
  collections: ["bar", "line"],
  pending: ["bar"],
  instructors: ["bar", "line"],
  vehicles: ["bar"],
  lessons: ["bar", "pie"],
};

export function ReportsModule() {
  const {
    settings,
    monthlySeries,
    students,
    courses,
    payments,
    instructors,
    vehicles,
    lessons,
    getStudentBalance,
    pushToast,
  } = useOwnerStore();

  const [report, setReport] = useState<ReportId>("revenue");
  const [range, setRange] = useState<"3M" | "6M" | "12M">("6M");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [chartTypes, setChartTypes] = useState<Record<ReportId, ChartViewType>>(
    DEFAULT_CHART_TYPE
  );

  const activeChartType = chartTypes[report];
  const setActiveChartType = (next: ChartViewType) => {
    setChartTypes((prev) => ({ ...prev, [report]: next }));
  };

  const slicedSeries = useMemo(() => {
    const n = range === "3M" ? 3 : range === "6M" ? 6 : 12;
    return monthlySeries.slice(-n);
  }, [monthlySeries, range]);

  const dateFilterActive = Boolean(fromDate || toDate);

  const reportData = useMemo(() => {
    const matchesDate = (dateISO: string) => {
      if (fromDate && dateISO < fromDate) return false;
      if (toDate && dateISO > toDate) return false;
      return true;
    };

    const allPendingFees = students.reduce(
      (sum, s) => sum + getStudentBalance(s.id).pendingBalance,
      0
    );

    const rangeLabel = `Last ${range === "3M" ? 3 : range === "6M" ? 6 : 12} months`;
    const dateRangeSummary = dateFilterActive
      ? `${fromDate ? formatDateShort(fromDate) : "Start"} – ${
          toDate ? formatDateShort(toDate) : "Today"
        }`
      : "All dates";

    switch (report) {
      case "revenue": {
        const enriched = slicedSeries.map((m) => ({
          month: m.month,
          schoolFeesRupees: Math.round(m.schoolFees * 1000),
          govtFeesRupees: Math.round(m.govtFees * 1000),
          enrollments: m.enrollments,
        }));
        const totalSchoolRev = enriched.reduce((a, m) => a + m.schoolFeesRupees, 0);
        const totalGovtRev = enriched.reduce((a, m) => a + m.govtFeesRupees, 0);
        const totalEnrollments = enriched.reduce((a, m) => a + m.enrollments, 0);

        const last = enriched[enriched.length - 1];
        const prev = enriched.length >= 2 ? enriched[enriched.length - 2] : null;
        const schoolDelta =
          last && prev ? calcDeltaPercent(last.schoolFeesRupees, prev.schoolFeesRupees) : null;
        const govtDelta =
          last && prev ? calcDeltaPercent(last.govtFeesRupees, prev.govtFeesRupees) : null;
        const enrollDelta =
          last && prev ? calcDeltaPercent(last.enrollments, prev.enrollments) : null;
        const pendingCount = students.filter(
          (s) => getStudentBalance(s.id).pendingBalance > 0
        ).length;

        const kpis: ReportKpiItem[] = [
          {
            label: "Total School Revenue",
            value: formatINR(totalSchoolRev),
            icon: IndianRupee,
            tone: "indigo",
            deltaPercent: schoolDelta,
            deltaLabel: prev && last ? `${last.month} vs ${prev.month}` : undefined,
            hint: rangeLabel,
          },
          {
            label: "Government Fees Collected",
            value: formatINR(totalGovtRev),
            icon: Landmark,
            tone: "teal",
            deltaPercent: govtDelta,
            deltaLabel: prev && last ? `${last.month} vs ${prev.month}` : undefined,
            hint: "RTO / Licence fees (separate)",
          },
          {
            label: "Total Enrollments",
            value: totalEnrollments.toLocaleString("en-IN"),
            icon: Users,
            tone: "navy",
            deltaPercent: enrollDelta,
            deltaLabel: prev && last ? `${last.month} vs ${prev.month}` : undefined,
            hint: rangeLabel,
          },
          {
            label: "Pending Student Fees",
            value: formatINR(allPendingFees),
            icon: Wallet,
            tone: allPendingFees > 0 ? "amber" : "teal",
            hint: `${pendingCount} ${pendingCount === 1 ? "student" : "students"} with balance due`,
          },
        ];

        const columns: ReportTableColumn[] = [
          { label: "Month", align: "left", minWidth: "120px" },
          { label: "School Fees (₹)", align: "right", minWidth: "150px" },
          { label: "Govt Fees (₹)", align: "right", minWidth: "140px" },
          { label: "Total Collected (₹)", align: "right", minWidth: "150px" },
          { label: "Enrollments", align: "right", minWidth: "110px" },
        ];

        const rows = enriched.map((m) => [
          m.month,
          formatINR(m.schoolFeesRupees),
          formatINR(m.govtFeesRupees),
          formatINR(m.schoolFeesRupees + m.govtFeesRupees),
          m.enrollments,
        ]);

        const csvHeaders = ["Month", "School Fees (₹)", "Govt Fees (₹)", "Enrollments"];
        const csvRows = enriched.map((m) => [
          m.month,
          m.schoolFeesRupees,
          m.govtFeesRupees,
          m.enrollments,
        ]);

        const footerRow = [
          `Total (${range})`,
          formatINR(totalSchoolRev),
          formatINR(totalGovtRev),
          formatINR(totalSchoolRev + totalGovtRev),
          totalEnrollments,
        ];

        const chart =
          activeChartType === "line" ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={enriched} margin={{ top: 10, right: 16, left: 6, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="month"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#64748B", fontSize: 12 }}
                  dy={8}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#64748B", fontSize: 12 }}
                  tickFormatter={(v) => formatCompactINR(Number(v))}
                  width={62}
                />
                <Tooltip
                  contentStyle={REPORT_TOOLTIP_STYLE}
                  formatter={(value, name) => [
                    formatINR(Number(value)),
                    name === "schoolFeesRupees" ? "School Fees" : "Govt / RTO Fees",
                  ]}
                />
                <Line
                  type="monotone"
                  dataKey="schoolFeesRupees"
                  name="schoolFeesRupees"
                  stroke={COLOR_PRIMARY}
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: "#FFFFFF", stroke: COLOR_PRIMARY, strokeWidth: 2 }}
                  activeDot={{ r: 5.5, fill: COLOR_PRIMARY }}
                />
                <Line
                  type="monotone"
                  dataKey="govtFeesRupees"
                  name="govtFeesRupees"
                  stroke={COLOR_SECONDARY}
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: "#FFFFFF", stroke: COLOR_SECONDARY, strokeWidth: 2 }}
                  activeDot={{ r: 5.5, fill: COLOR_SECONDARY }}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={enriched}
                margin={{ top: 10, right: 16, left: 6, bottom: 4 }}
                barGap={6}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="month"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#64748B", fontSize: 12 }}
                  dy={8}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#64748B", fontSize: 12 }}
                  tickFormatter={(v) => formatCompactINR(Number(v))}
                  width={62}
                />
                <Tooltip
                  cursor={{ fill: "#F8FAFC" }}
                  contentStyle={REPORT_TOOLTIP_STYLE}
                  formatter={(value, name) => [
                    formatINR(Number(value)),
                    name === "schoolFeesRupees" ? "School Fees" : "Govt / RTO Fees",
                  ]}
                />
                <Bar
                  dataKey="schoolFeesRupees"
                  name="schoolFeesRupees"
                  fill={COLOR_PRIMARY}
                  radius={[5, 5, 0, 0]}
                  maxBarSize={36}
                />
                <Bar
                  dataKey="govtFeesRupees"
                  name="govtFeesRupees"
                  fill={COLOR_SECONDARY}
                  radius={[5, 5, 0, 0]}
                  maxBarSize={36}
                />
              </BarChart>
            </ResponsiveContainer>
          );

        return {
          title: "Monthly Revenue Report",
          subtitle: `School fees vs. government/RTO fees • ${rangeLabel}`,
          kpis,
          legend: [
            { label: "School Fees", color: COLOR_PRIMARY },
            { label: "Government Fees", color: COLOR_SECONDARY },
          ],
          chart,
          tableTitle: "Monthly Revenue Breakdown",
          columns,
          rows,
          footerRow,
          csvHeaders,
          csvRows,
        };
      }

      case "registrations": {
        const list = students.filter((s) => matchesDate(s.enrolledDate));
        const activeCount = list.filter((s) => s.status === "Active").length;
        const completedCount = list.filter((s) => s.status === "Completed").length;
        const pendingDocsCount = list.filter((s) => s.status === "Pending Docs").length;
        const rangeEnrollments = slicedSeries.reduce((a, m) => a + m.enrollments, 0);
        const last = slicedSeries[slicedSeries.length - 1];
        const prev = slicedSeries.length >= 2 ? slicedSeries[slicedSeries.length - 2] : null;

        const kpis: ReportKpiItem[] = [
          {
            label: "Enrollments (Period)",
            value: rangeEnrollments.toLocaleString("en-IN"),
            icon: UserPlus,
            tone: "teal",
            deltaPercent:
              last && prev ? calcDeltaPercent(last.enrollments, prev.enrollments) : null,
            deltaLabel: prev && last ? `${last.month} vs ${prev.month}` : undefined,
            hint: rangeLabel,
          },
          {
            label: "Active Students",
            value: String(activeCount),
            icon: Users,
            tone: "indigo",
            hint: `${list.length} matching ${dateRangeSummary}`,
          },
          {
            label: "Completed Courses",
            value: String(completedCount),
            icon: CheckCircle2,
            tone: "navy",
            hint: "Finished training",
          },
          {
            label: "Pending Documents",
            value: String(pendingDocsCount),
            icon: AlertCircle,
            tone: pendingDocsCount > 0 ? "amber" : "teal",
            hint: "Follow-up required",
          },
        ];

        const chart =
          activeChartType === "line" ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={slicedSeries} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 12 }} dy={8} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 12 }} width={42} />
                <Tooltip contentStyle={REPORT_TOOLTIP_STYLE} formatter={(v) => [String(v), "Enrollments"]} />
                <Line
                  type="monotone"
                  dataKey="enrollments"
                  stroke={COLOR_SECONDARY}
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: "#FFFFFF", stroke: COLOR_SECONDARY, strokeWidth: 2 }}
                  activeDot={{ r: 5.5, fill: COLOR_SECONDARY }}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={slicedSeries} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 12 }} dy={8} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 12 }} width={42} />
                <Tooltip cursor={{ fill: "#F8FAFC" }} contentStyle={REPORT_TOOLTIP_STYLE} formatter={(v) => [String(v), "Enrollments"]} />
                <Bar dataKey="enrollments" fill={COLOR_SECONDARY} radius={[5, 5, 0, 0]} maxBarSize={38} />
              </BarChart>
            </ResponsiveContainer>
          );

        const columns: ReportTableColumn[] = [
          { label: "ID", align: "left", minWidth: "90px" },
          { label: "Student Name", align: "left", minWidth: "160px" },
          { label: "Course", align: "left", minWidth: "150px" },
          { label: "Enrolled Date", align: "left", minWidth: "120px" },
          { label: "Status", align: "left", minWidth: "110px" },
        ];
        const rows = list.map((s) => [
          s.id,
          s.name,
          s.course,
          formatDateShort(s.enrolledDate),
          s.status,
        ]);

        return {
          title: "Student Registration Report",
          subtitle: `Monthly enrollment trend (${rangeLabel}) & student roster (${dateRangeSummary})`,
          kpis,
          legend: [{ label: "Enrollments", color: COLOR_SECONDARY }],
          chart,
          tableTitle: "Registered Students",
          columns,
          rows,
          csvHeaders: ["ID", "Name", "Course", "Enrolled Date", "Status"],
          csvRows: rows,
        };
      }

      case "courses": {
        const data = courses.map((c) => {
          const enrolled = students.filter((s) => s.courseId === c.id);
          return {
            name: c.name,
            value: enrolled.length,
            revenuePotential: enrolled.reduce((a, s) => a + s.totalFee, 0),
          };
        });
        const totalEnrolled = data.reduce((a, d) => a + d.value, 0);
        const totalValue = data.reduce((a, d) => a + d.revenuePotential, 0);
        const avgFee = totalEnrolled > 0 ? totalValue / totalEnrolled : 0;

        const kpis: ReportKpiItem[] = [
          {
            label: "Active Courses",
            value: String(courses.filter((c) => c.status === "Active").length),
            icon: BookOpen,
            tone: "indigo",
            hint: `${courses.length} total courses offered`,
          },
          {
            label: "Total Enrolled",
            value: String(totalEnrolled),
            icon: Users,
            tone: "teal",
            hint: "Across all active batches",
          },
          {
            label: "Total Fee Value",
            value: formatINR(totalValue),
            icon: IndianRupee,
            tone: "navy",
            hint: "Contracted course fees",
          },
          {
            label: "Avg Fee / Student",
            value: formatINR(avgFee),
            icon: CreditCard,
            tone: "amber",
            hint: "Weighted across enrollments",
          },
        ];

        const chart =
          activeChartType === "bar" ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 12 }} dy={8} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 12 }} allowDecimals={false} width={42} />
                <Tooltip cursor={{ fill: "#F8FAFC" }} contentStyle={REPORT_TOOLTIP_STYLE} formatter={(v) => [String(v), "Students"]} />
                <Bar dataKey="value" radius={[5, 5, 0, 0]} maxBarSize={44}>
                  {data.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={64}
                  outerRadius={104}
                  paddingAngle={3}
                  strokeWidth={0}
                >
                  {data.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={REPORT_TOOLTIP_STYLE}
                  formatter={(v, name) => [`${v} students`, String(name)]}
                />
              </PieChart>
            </ResponsiveContainer>
          );

        const columns: ReportTableColumn[] = [
          { label: "Course", align: "left", minWidth: "180px" },
          { label: "Enrolled Students", align: "right", minWidth: "130px" },
          { label: "Share %", align: "right", minWidth: "90px" },
          { label: "Total Fee Value (₹)", align: "right", minWidth: "150px" },
        ];
        const rows = data.map((d) => [
          d.name,
          d.value,
          `${totalEnrolled > 0 ? Math.round((d.value / totalEnrolled) * 100) : 0}%`,
          formatINR(d.revenuePotential),
        ]);

        return {
          title: "Course Enrollment Report",
          subtitle: "Distribution of enrolled learners and contracted course fee value",
          kpis,
          legend: data.map((d, i) => ({
            label: d.name,
            color: PIE_COLORS[i % PIE_COLORS.length],
          })),
          chart,
          tableTitle: "Enrollment by Course",
          columns,
          rows,
          footerRow: ["Total", totalEnrolled, totalEnrolled > 0 ? "100%" : "0%", formatINR(totalValue)],
          csvHeaders: ["Course", "Enrolled Students", "Total Fee Value (₹)"],
          csvRows: data.map((d) => [d.name, d.value, d.revenuePotential]),
        };
      }

      case "collections": {
        const list = payments.filter((p) => matchesDate(p.date));
        const byMode = ["UPI", "Cash", "Card", "Bank Transfer"].map((m) => ({
          mode: m,
          amount: list.filter((p) => p.mode === m).reduce((a, p) => a + p.schoolFee, 0),
        }));
        const totalSchool = list.reduce((a, p) => a + p.schoolFee, 0);
        const totalGst = list.reduce((a, p) => a + p.gstAmount, 0);
        const totalGovt = list.reduce((a, p) => a + p.govtFee, 0);

        const kpis: ReportKpiItem[] = [
          {
            label: "School Fees Collected",
            value: formatINR(totalSchool),
            icon: IndianRupee,
            tone: "indigo",
            hint: dateRangeSummary,
          },
          {
            label: "GST Collected",
            value: formatINR(totalGst),
            icon: CreditCard,
            tone: "navy",
            hint: "Tax component on school fees",
          },
          {
            label: "Govt Fees Collected",
            value: formatINR(totalGovt),
            icon: Landmark,
            tone: "teal",
            hint: "RTO / Licence fees",
          },
          {
            label: "Total Receipts",
            value: String(list.length),
            icon: CheckCircle2,
            tone: "amber",
            hint: "Recorded transactions",
          },
        ];

        const chart =
          activeChartType === "line" ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={byMode} margin={{ top: 10, right: 16, left: 6, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="mode" axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 12 }} dy={8} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 12 }} tickFormatter={(v) => formatCompactINR(Number(v))} width={62} />
                <Tooltip contentStyle={REPORT_TOOLTIP_STYLE} formatter={(v) => [formatINR(Number(v)), "Collected"]} />
                <Line
                  type="monotone"
                  dataKey="amount"
                  stroke={COLOR_PRIMARY}
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: "#FFFFFF", stroke: COLOR_PRIMARY, strokeWidth: 2 }}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byMode} margin={{ top: 10, right: 16, left: 6, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="mode" axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 12 }} dy={8} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 12 }} tickFormatter={(v) => formatCompactINR(Number(v))} width={62} />
                <Tooltip cursor={{ fill: "#F8FAFC" }} contentStyle={REPORT_TOOLTIP_STYLE} formatter={(v) => [formatINR(Number(v)), "Collected"]} />
                <Bar dataKey="amount" fill={COLOR_PRIMARY} radius={[5, 5, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          );

        const columns: ReportTableColumn[] = [
          { label: "Receipt", align: "left", minWidth: "110px" },
          { label: "Date", align: "left", minWidth: "110px" },
          { label: "Student", align: "left", minWidth: "150px" },
          { label: "Mode", align: "left", minWidth: "110px" },
          { label: "School Fee", align: "right", minWidth: "115px" },
          { label: "GST", align: "right", minWidth: "95px" },
          { label: "Govt Fee", align: "right", minWidth: "100px" },
        ];
        const rows = list.map((p) => [
          p.receipt,
          formatDateShort(p.date),
          p.student,
          p.mode,
          formatINR(p.schoolFee),
          formatINR(p.gstAmount),
          formatINR(p.govtFee),
        ]);

        return {
          title: "Payment Collection Report",
          subtitle: `Collections by payment mode • ${dateRangeSummary}`,
          kpis,
          legend: [{ label: "School Fees Collected (₹)", color: COLOR_PRIMARY }],
          chart,
          tableTitle: "Payment Receipts",
          columns,
          rows,
          footerRow: [
            "Total",
            "",
            "",
            "",
            formatINR(totalSchool),
            formatINR(totalGst),
            formatINR(totalGovt),
          ],
          csvHeaders: ["Receipt", "Date", "Student", "Mode", "School Fee", "GST", "Govt Fee"],
          csvRows: list.map((p) => [
            p.receipt,
            formatDateShort(p.date),
            p.student,
            p.mode,
            p.schoolFee,
            p.gstAmount,
            p.govtFee,
          ]),
        };
      }

      case "pending": {
        const list = students
          .map((s) => ({ s, bal: getStudentBalance(s.id) }))
          .filter((x) => x.bal.pendingBalance > 0)
          .sort((a, b) => b.bal.pendingBalance - a.bal.pendingBalance);
        const totalPending = list.reduce((a, x) => a + x.bal.pendingBalance, 0);
        const highest = list[0]?.bal.pendingBalance ?? 0;
        const avgDue = list.length > 0 ? totalPending / list.length : 0;

        const chartData = list.slice(0, 8).map((x) => ({
          student: x.s.name.split(" ")[0] || x.s.name,
          fullName: x.s.name,
          pending: x.bal.pendingBalance,
        }));

        const kpis: ReportKpiItem[] = [
          {
            label: "Total Pending Fees",
            value: formatINR(totalPending),
            icon: Wallet,
            tone: totalPending > 0 ? "rose" : "teal",
            hint: "Outstanding school fee balance",
          },
          {
            label: "Students with Dues",
            value: String(list.length),
            icon: Users,
            tone: "amber",
            hint: `Out of ${students.length} enrolled`,
          },
          {
            label: "Highest Balance",
            value: formatINR(highest),
            icon: AlertCircle,
            tone: "navy",
            hint: list[0]?.s.name ?? "No pending dues",
          },
          {
            label: "Average Due",
            value: formatINR(avgDue),
            icon: IndianRupee,
            tone: "indigo",
            hint: "Per student with balance",
          },
        ];

        const chart =
          chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 16, left: 6, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="student" axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 12 }} dy={8} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 12 }} tickFormatter={(v) => formatCompactINR(Number(v))} width={62} />
                <Tooltip
                  cursor={{ fill: "#F8FAFC" }}
                  contentStyle={REPORT_TOOLTIP_STYLE}
                  formatter={(v) => [formatINR(Number(v)), "Pending Balance"]}
                />
                <Bar dataKey="pending" fill={COLOR_AMBER} radius={[5, 5, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          ) : null;

        const columns: ReportTableColumn[] = [
          { label: "Student", align: "left", minWidth: "160px" },
          { label: "Phone", align: "left", minWidth: "120px" },
          { label: "Course", align: "left", minWidth: "145px" },
          { label: "Total Fee", align: "right", minWidth: "110px" },
          { label: "Paid", align: "right", minWidth: "110px" },
          { label: "Pending Balance", align: "right", minWidth: "130px" },
        ];
        const rows = list.map(({ s, bal }) => [
          s.name,
          s.phone,
          s.course,
          formatINR(bal.totalFee),
          formatINR(bal.paidSchoolFee),
          formatINR(bal.pendingBalance),
        ]);

        return {
          title: "Pending Fees Report",
          subtitle: "Students with outstanding course fee balances (sorted highest first)",
          kpis,
          legend: [{ label: "Pending Balance (₹)", color: COLOR_AMBER }],
          chart,
          tableTitle: "Outstanding Balances",
          columns,
          rows,
          footerRow: [
            "Total Pending",
            "",
            "",
            formatINR(list.reduce((a, x) => a + x.bal.totalFee, 0)),
            formatINR(list.reduce((a, x) => a + x.bal.paidSchoolFee, 0)),
            formatINR(totalPending),
          ],
          csvHeaders: ["Student", "Phone", "Course", "Total Fee", "Paid", "Pending Balance"],
          csvRows: list.map(({ s, bal }) => [
            s.name,
            s.phone,
            s.course,
            bal.totalFee,
            bal.paidSchoolFee,
            bal.pendingBalance,
          ]),
        };
      }

      case "instructors": {
        const rowsData = instructors.map((ins) => {
          const insLessons = lessons.filter((l) => l.instructorId === ins.id);
          const done = insLessons.filter((l) => l.status === "Completed").length;
          const assignedStudents = students.filter((s) => s.instructorId === ins.id).length;
          return {
            name: ins.name,
            shortName: ins.name.split(" ")[0] || ins.name,
            students: assignedStudents,
            lessons: insLessons.length,
            completed: done,
            rate: insLessons.length === 0 ? 0 : Math.round((done / insLessons.length) * 100),
            rating: ins.rating.toFixed(1),
          };
        });
        const totalLessons = rowsData.reduce((a, r) => a + r.lessons, 0);
        const totalDone = rowsData.reduce((a, r) => a + r.completed, 0);
        const avgRate = totalLessons > 0 ? Math.round((totalDone / totalLessons) * 100) : 0;

        const kpis: ReportKpiItem[] = [
          {
            label: "Total Instructors",
            value: String(instructors.length),
            icon: UserCheck,
            tone: "indigo",
            hint: `${instructors.filter((i) => i.status === "On Shift" || i.status === "Available").length} currently active`,
          },
          {
            label: "Assigned Lessons",
            value: String(totalLessons),
            icon: Calendar,
            tone: "navy",
            hint: "Across all instructors",
          },
          {
            label: "Completed Lessons",
            value: String(totalDone),
            icon: CheckCircle2,
            tone: "teal",
            hint: "Successfully conducted",
          },
          {
            label: "Avg Completion Rate",
            value: `${avgRate}%`,
            icon: TrendingUp,
            tone: "amber",
            hint: "Completed vs assigned",
          },
        ];

        const chart =
          activeChartType === "line" ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rowsData} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="shortName" axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 12 }} dy={8} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 12 }} allowDecimals={false} width={40} />
                <Tooltip contentStyle={REPORT_TOOLTIP_STYLE} />
                <Line type="monotone" dataKey="lessons" name="Total Lessons" stroke={COLOR_PRIMARY} strokeWidth={2.5} dot={{ r: 3.5 }} />
                <Line type="monotone" dataKey="completed" name="Completed" stroke={COLOR_SECONDARY} strokeWidth={2.5} dot={{ r: 3.5 }} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rowsData} margin={{ top: 10, right: 16, left: 4, bottom: 4 }} barGap={5}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="shortName" axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 12 }} dy={8} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 12 }} allowDecimals={false} width={40} />
                <Tooltip cursor={{ fill: "#F8FAFC" }} contentStyle={REPORT_TOOLTIP_STYLE} />
                <Bar dataKey="lessons" name="Total Lessons" fill={COLOR_PRIMARY} radius={[5, 5, 0, 0]} maxBarSize={30} />
                <Bar dataKey="completed" name="Completed" fill={COLOR_SECONDARY} radius={[5, 5, 0, 0]} maxBarSize={30} />
              </BarChart>
            </ResponsiveContainer>
          );

        const columns: ReportTableColumn[] = [
          { label: "Instructor", align: "left", minWidth: "160px" },
          { label: "Assigned Students", align: "right", minWidth: "130px" },
          { label: "Lessons", align: "right", minWidth: "90px" },
          { label: "Completed", align: "right", minWidth: "100px" },
          { label: "Completion %", align: "right", minWidth: "110px" },
          { label: "Rating", align: "right", minWidth: "85px" },
        ];
        const rows = rowsData.map((r) => [
          r.name,
          r.students,
          r.lessons,
          r.completed,
          `${r.rate}%`,
          r.rating,
        ]);

        return {
          title: "Instructor Performance Report",
          subtitle: "Lesson delivery volume, completion ratio, and student ratings",
          kpis,
          legend: [
            { label: "Total Lessons", color: COLOR_PRIMARY },
            { label: "Completed", color: COLOR_SECONDARY },
          ],
          chart,
          tableTitle: "Instructor Summary",
          columns,
          rows,
          csvHeaders: ["Instructor", "Assigned Students", "Lessons", "Completed", "Completion %", "Rating"],
          csvRows: rows,
        };
      }

      case "vehicles": {
        const rowsData = vehicles.map((v) => {
          const usedLessons = lessons.filter(
            (l) => l.vehicleId === v.id && l.status !== "Cancelled"
          ).length;
          const maintCost = v.maintenanceRecords.reduce((a, m) => a + m.cost, 0);
          return {
            reg: v.reg,
            model: v.model,
            type: v.type,
            lessons: usedLessons,
            maintCost,
            status: v.status,
          };
        });
        const totalBooked = rowsData.reduce((a, r) => a + r.lessons, 0);
        const totalMaint = rowsData.reduce((a, r) => a + r.maintCost, 0);
        const availableCount = vehicles.filter((v) => v.status === "Available").length;

        const kpis: ReportKpiItem[] = [
          {
            label: "Total Fleet",
            value: String(vehicles.length),
            icon: Car,
            tone: "indigo",
            hint: `${availableCount} currently available`,
          },
          {
            label: "Lessons Booked",
            value: String(totalBooked),
            icon: Calendar,
            tone: "teal",
            hint: "Non-cancelled lesson slots",
          },
          {
            label: "Maintenance Spend",
            value: formatINR(totalMaint),
            icon: Wallet,
            tone: "amber",
            hint: "Total logged service costs",
          },
          {
            label: "In Maintenance",
            value: String(vehicles.filter((v) => v.status === "Maintenance").length),
            icon: AlertCircle,
            tone: "navy",
            hint: "Currently unavailable",
          },
        ];

        const chart = (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rowsData} margin={{ top: 10, right: 16, left: 4, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="reg"
                axisLine={false}
                tickLine={false}
                tick={{ fill: "#64748B", fontSize: 11 }}
                dy={8}
              />
              <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 12 }} allowDecimals={false} width={40} />
              <Tooltip cursor={{ fill: "#F8FAFC" }} contentStyle={REPORT_TOOLTIP_STYLE} />
              <Bar dataKey="lessons" name="Lessons Booked" fill={COLOR_PRIMARY} radius={[5, 5, 0, 0]} maxBarSize={38} />
            </BarChart>
          </ResponsiveContainer>
        );

        const columns: ReportTableColumn[] = [
          { label: "Reg No.", align: "left", minWidth: "130px" },
          { label: "Model", align: "left", minWidth: "140px" },
          { label: "Type", align: "left", minWidth: "100px" },
          { label: "Lessons Booked", align: "right", minWidth: "120px" },
          { label: "Maintenance Spend", align: "right", minWidth: "140px" },
          { label: "Status", align: "left", minWidth: "110px" },
        ];
        const rows = rowsData.map((r) => [
          r.reg,
          r.model,
          r.type,
          r.lessons,
          formatINR(r.maintCost),
          r.status,
        ]);

        return {
          title: "Vehicle Utilization Report",
          subtitle: "Fleet booking frequency and cumulative maintenance expenditure",
          kpis,
          legend: [{ label: "Lessons Booked", color: COLOR_PRIMARY }],
          chart,
          tableTitle: "Fleet Breakdown",
          columns,
          rows,
          footerRow: ["Total Fleet", "", "", totalBooked, formatINR(totalMaint), ""],
          csvHeaders: ["Reg No.", "Model", "Type", "Lessons Booked", "Maintenance Spend", "Status"],
          csvRows: rowsData.map((r) => [r.reg, r.model, r.type, r.lessons, r.maintCost, r.status]),
        };
      }

      default: {
        const list = lessons.filter((l) => matchesDate(l.date));
        const counts = (
          [
            { status: "Completed", color: COLOR_SECONDARY },
            { status: "Scheduled", color: COLOR_PRIMARY },
            { status: "In Progress", color: COLOR_BLUE },
            { status: "Cancelled", color: COLOR_ROSE },
          ] as const
        ).map((item) => ({
          status: item.status,
          color: item.color,
          count: list.filter((l) => l.status === item.status).length,
        }));

        const completedCount = counts.find((c) => c.status === "Completed")?.count ?? 0;
        const activeCount =
          (counts.find((c) => c.status === "Scheduled")?.count ?? 0) +
          (counts.find((c) => c.status === "In Progress")?.count ?? 0);
        const completionRate =
          list.length === 0 ? 0 : Math.round((completedCount / list.length) * 100);

        const kpis: ReportKpiItem[] = [
          {
            label: "Total Lessons",
            value: String(list.length),
            icon: Calendar,
            tone: "indigo",
            hint: dateRangeSummary,
          },
          {
            label: "Completed",
            value: String(completedCount),
            icon: CheckCircle2,
            tone: "teal",
            hint: "Finished sessions",
          },
          {
            label: "Scheduled / In Progress",
            value: String(activeCount),
            icon: Users,
            tone: "navy",
            hint: "Upcoming & active",
          },
          {
            label: "Completion Rate",
            value: `${completionRate}%`,
            icon: TrendingUp,
            tone: "amber",
            hint: "Completed of total lessons",
          },
        ];

        const chart =
          activeChartType === "pie" ? (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={counts}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  innerRadius={64}
                  outerRadius={104}
                  paddingAngle={3}
                  strokeWidth={0}
                >
                  {counts.map((c) => (
                    <Cell key={c.status} fill={c.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={REPORT_TOOLTIP_STYLE} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={counts} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="status" axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 12 }} dy={8} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 12 }} allowDecimals={false} width={40} />
                <Tooltip cursor={{ fill: "#F8FAFC" }} contentStyle={REPORT_TOOLTIP_STYLE} formatter={(v) => [String(v), "Lessons"]} />
                <Bar dataKey="count" radius={[5, 5, 0, 0]} maxBarSize={48}>
                  {counts.map((c) => (
                    <Cell key={c.status} fill={c.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          );

        const columns: ReportTableColumn[] = [
          { label: "Status", align: "left", minWidth: "160px" },
          { label: "Lesson Count", align: "right", minWidth: "120px" },
          { label: "Share %", align: "right", minWidth: "110px" },
        ];
        const rows = counts.map((c) => [
          c.status,
          c.count,
          `${list.length === 0 ? 0 : Math.round((c.count / list.length) * 100)}%`,
        ]);

        return {
          title: "Lesson Completion Report",
          subtitle: `Status breakdown for scheduled and completed lessons • ${dateRangeSummary}`,
          kpis,
          legend: counts.map((c) => ({ label: c.status, color: c.color })),
          chart,
          tableTitle: "Status Distribution",
          columns,
          rows,
          footerRow: ["Total", list.length, list.length > 0 ? "100%" : "0%"],
          csvHeaders: ["Status", "Lesson Count", "Share %"],
          csvRows: rows,
        };
      }
    }
  }, [
    report,
    slicedSeries,
    range,
    students,
    courses,
    payments,
    instructors,
    vehicles,
    lessons,
    fromDate,
    toDate,
    dateFilterActive,
    activeChartType,
    getStudentBalance,
  ]);

  const handleExport = () => {
    exportToCsv(
      `drivesaarthi-${report}-report.csv`,
      reportData.csvHeaders,
      reportData.csvRows
    );
    pushToast("success", "CSV exported", `${reportData.title} downloaded.`);
  };

  return (
    <div className="space-y-5">
      {/* Print-only header */}
      <div className="hidden border-b border-slate-300 pb-3 print:block">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          {settings.schoolName}
        </p>
        <h1 className="text-xl font-bold text-slate-900">{reportData.title}</h1>
        <p className="text-xs text-slate-500">
          {reportData.subtitle} • Printed on {new Date().toLocaleDateString("en-IN")}
        </p>
      </div>

      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-[24px] font-bold leading-tight tracking-tight text-[#101D32] sm:text-[26px]">
            Reports &amp; Analytics
          </h1>
          <p className="mt-1 text-[13px] text-slate-500">
            Track revenue, enrollments, fleet usage, and operational performance across your driving school.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-[13px] font-semibold text-slate-700 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-slate-500" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg bg-[#101D32] px-3.5 text-[13px] font-semibold text-white shadow-2xs transition-colors hover:bg-indigo-700"
          >
            <Printer className="h-4 w-4" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Segmented Scrollable Report Tabs */}
      <div className="border-b border-slate-200 print:hidden">
        <div
          role="tablist"
          aria-label="Report categories"
          className="-mb-px flex gap-1 overflow-x-auto pb-px"
        >
          {REPORT_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = report === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setReport(tab.id)}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-[13px] font-medium transition-colors ${
                  active
                    ? "border-indigo-700 font-semibold text-[#101D32]"
                    : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? "text-indigo-700" : "text-slate-400"
                  }`}
                />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Date Filters Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(16,29,50,0.03)] print:hidden">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wide text-slate-500">
            <Calendar className="h-3.5 w-3.5 text-slate-400" />
            Period
          </span>
          <div
            role="group"
            aria-label="Trend date range"
            className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5"
          >
            {(
              [
                { id: "3M", label: "3 Months" },
                { id: "6M", label: "6 Months" },
                { id: "12M", label: "12 Months" },
              ] as const
            ).map((opt) => {
              const active = range === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRange(opt.id)}
                  aria-pressed={active}
                  className={`h-7 cursor-pointer rounded-md px-3 text-[12px] font-semibold transition-colors ${
                    active
                      ? "bg-[#101D32] text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <label
              htmlFor="report-from-date"
              className="text-[12px] font-medium text-slate-500"
            >
              From
            </label>
            <input
              id="report-from-date"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-[12px] text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <label
              htmlFor="report-to-date"
              className="text-[12px] font-medium text-slate-500"
            >
              To
            </label>
            <input
              id="report-to-date"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-[12px] text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>
          {dateFilterActive && (
            <button
              type="button"
              onClick={() => {
                setFromDate("");
                setToDate("");
              }}
              className="h-8 cursor-pointer rounded-lg px-2.5 text-[12px] font-semibold text-indigo-700 hover:bg-indigo-50"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Summary KPI Cards */}
      <ReportKpiCards items={reportData.kpis} />

      {/* Interactive Chart Card */}
      {reportData.chart && (
        <ReportChartCard
          title={reportData.title}
          subtitle={reportData.subtitle}
          availableTypes={AVAILABLE_CHART_TYPES[report]}
          activeType={activeChartType}
          onChangeType={setActiveChartType}
          legend={reportData.legend}
        >
          <div className="h-[290px] w-full sm:h-[320px]">{reportData.chart}</div>
        </ReportChartCard>
      )}

      {/* Detailed Data Table */}
      <ReportDataTable
        title={reportData.tableTitle}
        columns={reportData.columns}
        rows={reportData.rows}
        footerRow={reportData.footerRow}
      />
    </div>
  );
}
