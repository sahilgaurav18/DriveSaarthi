"use client";

import React from "react";
import Link from "next/link";
import { Award, CheckCircle2, ClipboardCheck, TrendingUp } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useStudentData } from "@/components/student/StudentDataProvider";
import {
  EmptyStateCard,
  EnrollmentStatusBadge,
  StudentCard,
  StudentLoadingSkeleton,
  StudentPageHeader,
  formatShortDate,
} from "@/components/student/StudentUi";

export default function StudentProgressPage() {
  const { overview, loading, refreshing, refresh } = useStudentData();

  if (loading && !overview) return <StudentLoadingSkeleton />;

  const progress = overview?.progress;
  const stats = overview?.stats;
  const enrollments = overview?.enrollments ?? [];

  const chartData = [
    { name: "Mastered", value: progress?.mastered_skills ?? 0, fill: "#0F766E" },
    { name: "Competent", value: progress?.competent_skills ?? 0, fill: "#2563EB" },
    { name: "Practicing", value: progress?.practicing_skills ?? 0, fill: "#F59E0B" },
    { name: "Not Started", value: progress?.not_started_skills ?? 0, fill: "#94A3B8" },
  ];

  return (
    <div className="space-y-6">
      <StudentPageHeader
        eyebrow="Learning & Performance"
        title="My Learning & Progress"
        description="Real lesson completion, attendance percentage, instructor skill evaluations, and course mastery."
        onRefresh={() => void refresh()}
        refreshing={refreshing}
        actions={
          <Link
            href="/student/practice-tests"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#101D32] hover:bg-slate-50"
          >
            <ClipboardCheck className="h-3.5 w-3.5 text-[#2563EB]" />
            Self-Study Quiz
          </Link>
        }
      />

      {/* Real KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StudentCard className="p-5">
          <p className="text-xs font-semibold text-slate-500">Overall Progress</p>
          <p className="mt-1.5 font-[family-name:var(--font-heading)] text-2xl font-bold tabular-nums text-[#101D32]">
            {stats?.overall_learning_progress ?? 0}%
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {progress?.completed_lessons ?? 0}/{progress?.total_enrolled_lessons ?? 0} lessons completed
          </p>
        </StudentCard>
        <StudentCard className="p-5">
          <p className="text-xs font-semibold text-slate-500">Average Skill Score</p>
          <p className="mt-1.5 font-[family-name:var(--font-heading)] text-2xl font-bold tabular-nums text-[#2563EB]">
            {(progress?.total_evaluations ?? 0) > 0 ? `${progress?.average_score}/100` : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {progress?.total_evaluations ?? 0} instructor evaluation
            {progress?.total_evaluations === 1 ? "" : "s"}
          </p>
        </StudentCard>
        <StudentCard className="p-5">
          <p className="text-xs font-semibold text-slate-500">Attendance Rate</p>
          <p className="mt-1.5 font-[family-name:var(--font-heading)] text-2xl font-bold tabular-nums text-emerald-700">
            {stats?.attendance_rate !== null && stats?.attendance_rate !== undefined
              ? `${stats.attendance_rate}%`
              : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {stats?.completed_classes ?? 0} attended • {stats?.missed_classes ?? 0} missed
          </p>
        </StudentCard>
        <StudentCard className="p-5">
          <p className="text-xs font-semibold text-slate-500">Certificates Earned</p>
          <p className="mt-1.5 font-[family-name:var(--font-heading)] text-2xl font-bold tabular-nums text-teal-700">
            {stats?.certificates_earned ?? 0}
          </p>
          <Link
            href="/student/certificates"
            className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
          >
            <Award className="h-3.5 w-3.5" /> View certificates
          </Link>
        </StudentCard>
      </div>

      {/* Course-wise Progress + Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <StudentCard className="p-6 lg:col-span-2">
          <h2 className="font-[family-name:var(--font-heading)] text-base font-bold text-[#101D32]">
            Course-Wise Progress
          </h2>
          <p className="text-xs text-slate-500">Completed vs remaining practical lessons per enrollment.</p>

          <div className="mt-5 space-y-4">
            {enrollments.length === 0 ? (
              <p className="rounded-xl bg-slate-50 p-5 text-center text-xs text-slate-500">
                No enrolled courses yet.
              </p>
            ) : (
              enrollments.map((enr) => (
                <div key={enr.id} className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold text-[#101D32]">{enr.course.name}</p>
                    <EnrollmentStatusBadge status={enr.display_status} />
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
                    <span>
                      {enr.completed_lessons} completed • {enr.remaining_lessons} remaining (of{" "}
                      {enr.total_lessons})
                    </span>
                    <span className="font-bold tabular-nums text-[#101D32]">
                      {enr.progress_percent}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#17AFA0] transition-all"
                      style={{ width: `${enr.progress_percent}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </StudentCard>

        <StudentCard className="p-6">
          <h2 className="font-[family-name:var(--font-heading)] text-base font-bold text-[#101D32]">
            Skill Breakdown
          </h2>
          <p className="text-xs text-slate-500">Count of evaluations by mastery level.</p>
          {(progress?.total_evaluations ?? 0) === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-500">
              Evaluations recorded by your instructor will populate this chart automatically.
            </div>
          ) : (
            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                    {chartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </StudentCard>
      </div>

      {/* Instructor Evaluations */}
      <StudentCard className="p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-[family-name:var(--font-heading)] text-base font-bold text-[#101D32]">
              Instructor Evaluations
            </h2>
            <p className="text-xs text-slate-500">
              Detailed feedback submitted after practical driving lessons.
            </p>
          </div>
          <TrendingUp className="h-5 w-5 text-[#176B87]" />
        </div>

        <div className="mt-5">
          {!progress || progress.evaluations.length === 0 ? (
            <EmptyStateCard
              icon={CheckCircle2}
              title="No skill evaluations yet"
              description="After your practical lessons, your assigned instructor will log real scores, strengths, and improvement tips here."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {progress.evaluations.map((ev) => (
                <div key={ev.id} className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[#101D32]">{ev.skill_area}</p>
                      <p className="text-[11px] text-slate-500">
                        Evaluated {formatShortDate(ev.evaluated_at)}
                      </p>
                    </div>
                    <span className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#2563EB]">
                      {ev.score}/100
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-[#2563EB]"
                      style={{ width: `${Math.min(100, Math.max(0, ev.score))}%` }}
                    />
                  </div>
                  <p className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-[#0F766E]">
                    {ev.status.replace(/_/g, " ")}
                  </p>
                  {ev.strengths ? (
                    <p className="mt-2 text-xs text-slate-700">
                      <strong>Strengths:</strong> {ev.strengths}
                    </p>
                  ) : null}
                  {ev.areas_to_improve ? (
                    <p className="mt-1 text-xs text-amber-800">
                      <strong>Focus next:</strong> {ev.areas_to_improve}
                    </p>
                  ) : null}
                  {ev.instructor_remarks ? (
                    <p className="mt-1 text-xs italic text-slate-500">
                      &ldquo;{ev.instructor_remarks}&rdquo;
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>
      </StudentCard>
    </div>
  );
}
