"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Award, CheckCircle2, FileBadge2, Printer, X } from "lucide-react";
import { useStudentData } from "@/components/student/StudentDataProvider";
import {
  EmptyStateCard,
  PaymentStatusBadge,
  StudentCard,
  StudentLoadingSkeleton,
  StudentPageHeader,
  formatCategoryLabel,
  formatShortDate,
} from "@/components/student/StudentUi";
import { StudentCertificateItemApi } from "@/types/api";

export default function StudentCertificatesPage() {
  const { overview, loading, refreshing, refresh } = useStudentData();
  const [selected, setSelected] = useState<StudentCertificateItemApi | null>(null);

  if (loading && !overview) return <StudentLoadingSkeleton />;

  const certificates = overview?.certificates ?? [];
  const licences = overview?.licences ?? [];

  return (
    <div className="space-y-6">
      <StudentPageHeader
        eyebrow="Achievements & Licences"
        title="Certificates"
        description="Course completion certificates derived strictly from your completed enrollments, plus your official licence application records."
        onRefresh={() => void refresh()}
        refreshing={refreshing}
        actions={
          <Link
            href="/student/licence"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#101D32] hover:bg-slate-50"
          >
            <FileBadge2 className="h-3.5 w-3.5 text-[#0F766E]" />
            Licence Status
          </Link>
        }
      />

      {/* Completion Certificates */}
      <section className="space-y-4">
        <h2 className="font-[family-name:var(--font-heading)] text-lg font-bold text-[#101D32]">
          Course Completion Certificates ({certificates.length})
        </h2>

        {certificates.length === 0 ? (
          <EmptyStateCard
            icon={Award}
            title="No completion certificates yet"
            description="Complete all required lessons in an enrolled course. Once your driving school marks the enrollment as Completed, your printable completion certificate will appear here automatically."
            actionLabel="View Learning Progress"
            actionHref="/student/progress"
          />
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {certificates.map((cert) => (
              <StudentCard key={cert.certificate_code} className="overflow-hidden">
                <div className="bg-gradient-to-br from-[#101D32] via-[#163B5E] to-[#0F766E] p-5 text-white">
                  <div className="flex items-start justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15">
                      <Award className="h-6 w-6 text-[#F2A541]" />
                    </div>
                    <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold">
                      {cert.certificate_code}
                    </span>
                  </div>
                  <h3 className="mt-4 text-lg font-bold">{cert.course_name}</h3>
                  <p className="mt-0.5 text-xs text-sky-100/90">
                    {formatCategoryLabel(cert.vehicle_category)} • {cert.school_name}
                  </p>
                </div>
                <div className="space-y-3 p-5 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="text-slate-400">Awarded To</span>
                      <p className="font-semibold text-[#101D32]">{cert.student_name}</p>
                    </div>
                    <div>
                      <span className="text-slate-400">Completed On</span>
                      <p className="font-semibold text-[#101D32]">
                        {formatShortDate(cert.completed_on)}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-400">Lessons Completed</span>
                      <p className="font-semibold text-[#101D32]">
                        {cert.completed_lessons}/{cert.total_lessons}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-400">Instructor</span>
                      <p className="font-semibold text-[#101D32]">
                        {cert.instructor_name || "School Trainer"}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelected(cert)}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#101D32] py-2.5 text-xs font-semibold text-white hover:bg-[#163B5E]"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Preview &amp; Print Certificate
                  </button>
                </div>
              </StudentCard>
            ))}
          </div>
        )}
      </section>

      {/* Licence Applications Summary */}
      <section className="space-y-4">
        <h2 className="font-[family-name:var(--font-heading)] text-lg font-bold text-[#101D32]">
          Licence Records ({licences.length})
        </h2>
        {licences.length === 0 ? (
          <StudentCard className="p-6 text-center text-xs text-slate-500">
            No Learner&apos;s Licence (LL) or Driving Licence (DL) applications recorded yet.
          </StudentCard>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {licences.map((lic) => (
              <StudentCard key={lic.id} className="p-5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold capitalize text-[#101D32]">
                      {lic.licence_type.replace(/_/g, " ")} Licence ({lic.vehicle_class})
                    </p>
                    <p className="mt-0.5 text-slate-500">
                      {lic.application_number ? `App #: ${lic.application_number}` : "Pending app number"}
                    </p>
                  </div>
                  <PaymentStatusBadge status={lic.status} />
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3">
                  <div>
                    <span className="text-slate-400">Licence #</span>
                    <p className="font-semibold text-[#101D32]">{lic.licence_number || "Not issued"}</p>
                  </div>
                  <div>
                    <span className="text-slate-400">Test Date</span>
                    <p className="font-semibold text-[#101D32]">
                      {lic.test_date ? formatShortDate(lic.test_date) : "Not scheduled"}
                    </p>
                  </div>
                </div>
              </StudentCard>
            ))}
          </div>
        )}
      </section>

      {/* Printable Certificate Modal */}
      {selected ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#081827]/70 p-4 backdrop-blur-[2px] print:bg-white print:p-0">
          <div className="w-full max-w-2xl rounded-2xl border-4 border-[#101D32] bg-white p-8 text-center shadow-2xl print:max-w-none print:shadow-none">
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="absolute right-6 top-6 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 print:hidden"
              aria-label="Close certificate"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#101D32] text-[#F2A541]">
              <Award className="h-8 w-8" />
            </div>
            <p className="mt-4 text-xs font-bold uppercase tracking-[0.2em] text-[#176B87]">
              Certificate of Completion
            </p>
            <h3 className="mt-1 font-[family-name:var(--font-serif-accent)] text-3xl italic text-[#101D32]">
              {selected.school_name}
            </h3>
            <p className="mt-5 text-sm text-slate-500">This certifies that</p>
            <p className="mt-1 font-[family-name:var(--font-heading)] text-2xl font-bold text-[#101D32]">
              {selected.student_name}
            </p>
            <p className="text-xs font-medium text-slate-500">
              Student ID: {selected.admission_number}
            </p>
            <p className="mt-4 text-sm text-slate-600">
              has successfully completed the driving training program
            </p>
            <p className="mt-1 text-lg font-bold text-[#2563EB]">{selected.course_name}</p>
            <p className="mt-1 text-xs text-slate-500">
              ({selected.completed_lessons} of {selected.total_lessons} practical lessons completed
              {selected.average_score !== null ? ` • Average Score: ${selected.average_score}/100` : ""})
            </p>

            <div className="mt-6 flex items-center justify-between border-t border-slate-200 pt-4 text-left text-xs text-slate-500">
              <div>
                <p className="font-semibold text-[#101D32]">
                  {selected.instructor_name || "Authorized Trainer"}
                </p>
                <p>Instructor</p>
              </div>
              <div className="text-center">
                <p className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Verified Record
                </p>
                <p className="font-mono text-[11px]">{selected.certificate_code}</p>
              </div>
              <div className="text-right">
                <p className="font-semibold text-[#101D32]">
                  {formatShortDate(selected.completed_on)}
                </p>
                <p>Completion Date</p>
              </div>
            </div>

            <div className="mt-6 flex justify-center gap-3 print:hidden">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#101D32] px-5 py-2 text-xs font-semibold text-white hover:bg-[#163B5E]"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Certificate
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
