"use client";

import React from "react";
import Link from "next/link";
import {
  CalendarClock,
  Car,
  Clock,
  GraduationCap,
  HelpCircle,
  Mail,
  Phone,
} from "lucide-react";
import { useStudentData } from "@/components/student/StudentDataProvider";
import {
  EmptyStateCard,
  StudentCard,
  StudentLoadingSkeleton,
  StudentPageHeader,
  formatDateTime,
} from "@/components/student/StudentUi";
import { getUserInitials } from "@/services/auth.service";

function formatWorkingHours(wh: Record<string, unknown> | Array<unknown> | null): string {
  if (!wh || Array.isArray(wh)) return "Schedule set by driving school";
  const start = typeof wh.shift_start === "string" ? wh.shift_start : null;
  const end = typeof wh.shift_end === "string" ? wh.shift_end : null;
  const days = Array.isArray(wh.days) ? (wh.days as string[]).join(", ") : null;
  if (start && end && days) return `${start} – ${end} (${days})`;
  if (start && end) return `${start} – ${end}`;
  if (days) return days;
  return "Schedule set by driving school";
}

function formatSpecs(specs: string[] | Record<string, unknown> | null): string[] {
  if (!specs) return [];
  if (Array.isArray(specs)) return specs.map((s) => String(s));
  return Object.keys(specs);
}

export default function StudentInstructorPage() {
  const { overview, loading, refreshing, refresh } = useStudentData();

  if (loading && !overview) return <StudentLoadingSkeleton />;

  const instructors = overview?.instructors ?? [];

  return (
    <div className="space-y-6">
      <StudentPageHeader
        eyebrow="Mentorship"
        title="My Instructor"
        description="Contact details, availability, assigned courses, and upcoming sessions for instructors assigned to you."
        onRefresh={() => void refresh()}
        refreshing={refreshing}
      />

      {instructors.length === 0 ? (
        <EmptyStateCard
          icon={GraduationCap}
          title="No instructor assigned yet"
          description="Once your driving school assigns an instructor to your active enrollment, their full profile, shift timings, and next class will appear here."
          actionLabel="Contact Support"
          actionHref="/student/support"
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {instructors.map((inst) => {
            const specs = formatSpecs(inst.specializations);
            return (
              <StudentCard key={inst.id} className="overflow-hidden">
                <div className="flex items-center gap-4 bg-gradient-to-r from-[#101D32] to-[#163B5E] p-5 text-white">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/15 text-xl font-bold">
                    {getUserInitials(inst.full_name, "")}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-lg font-bold">{inst.full_name}</h2>
                      <span className="rounded-full bg-[#17AFA0]/25 px-2 py-0.5 text-[10px] font-semibold text-teal-100 ring-1 ring-teal-300/40">
                        {inst.is_active ? "Active Instructor" : "Unavailable"}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-sky-100/90">
                      {inst.assigned_course_names.join(" • ") || "Assigned Driving Instructor"}
                    </p>
                  </div>
                </div>

                <div className="space-y-4 p-5 text-sm">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-xl bg-slate-50 p-3.5 text-xs">
                      <p className="flex items-center gap-1.5 font-medium text-slate-400">
                        <Clock className="h-3.5 w-3.5" />
                        Availability
                      </p>
                      <p className="mt-1 font-semibold text-[#101D32]">
                        {formatWorkingHours(inst.working_hours)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3.5 text-xs">
                      <p className="flex items-center gap-1.5 font-medium text-slate-400">
                        <CalendarClock className="h-3.5 w-3.5" />
                        Next Class
                      </p>
                      <p className="mt-1 font-semibold text-[#101D32]">
                        {inst.next_class_at ? formatDateTime(inst.next_class_at) : "Not scheduled"}
                      </p>
                    </div>
                  </div>

                  {inst.vehicle_label ? (
                    <div className="flex items-center gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-700">
                      <Car className="h-4 w-4 text-[#176B87]" />
                      <span>Training Vehicle:</span>
                      <strong className="text-[#101D32]">{inst.vehicle_label}</strong>
                    </div>
                  ) : null}

                  {specs.length > 0 ? (
                    <div>
                      <p className="text-xs font-semibold text-slate-500">Specializations</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {specs.map((s) => (
                          <span
                            key={s}
                            className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-blue-700"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                    {inst.phone ? (
                      <a
                        href={`tel:${inst.phone}`}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#101D32] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#163B5E]"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        Call {inst.phone}
                      </a>
                    ) : null}
                    {inst.email ? (
                      <a
                        href={`mailto:${inst.email}`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#101D32] hover:bg-slate-50"
                      >
                        <Mail className="h-3.5 w-3.5" />
                        Email
                      </a>
                    ) : null}
                    <Link
                      href="/student/support"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#2563EB] hover:bg-blue-50"
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      Request Assistance
                    </Link>
                  </div>
                </div>
              </StudentCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
