"use client";

import React from "react";
import Link from "next/link";
import { Award, CalendarClock, FileBadge2 } from "lucide-react";
import { useStudentData } from "@/components/student/StudentDataProvider";
import {
  EmptyStateCard,
  PaymentStatusBadge,
  StudentCard,
  StudentLoadingSkeleton,
  StudentPageHeader,
  formatShortDate,
} from "@/components/student/StudentUi";

export default function StudentLicencePage() {
  const { overview, loading, refreshing, refresh } = useStudentData();

  if (loading && !overview) return <StudentLoadingSkeleton />;

  const licences = overview?.licences ?? [];

  return (
    <div className="space-y-6">
      <StudentPageHeader
        eyebrow="RTO & Licensing"
        title="Licence Status"
        description="Official Learner's Licence (LL) and Driving Licence (DL) application records maintained by your driving school."
        onRefresh={() => void refresh()}
        refreshing={refreshing}
        actions={
          <Link
            href="/student/certificates"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#101D32] hover:bg-slate-50"
          >
            <Award className="h-3.5 w-3.5 text-[#0F766E]" />
            Certificates
          </Link>
        }
      />

      {licences.length === 0 ? (
        <EmptyStateCard
          icon={FileBadge2}
          title="No licence applications yet"
          description="When your school submits a Learner's Licence or Driving Licence application for you, its RTO number, test date, and status will appear here."
          actionLabel="Ask About Licence Assistance"
          actionHref="/student/support"
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {licences.map((lic) => (
            <StudentCard key={lic.id} className="space-y-4 p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold capitalize text-[#101D32]">
                    {lic.licence_type.replace(/_/g, " ")} Licence — {lic.vehicle_class}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {lic.rto_office ? `RTO: ${lic.rto_office}` : "RTO office pending"}
                  </p>
                </div>
                <PaymentStatusBadge status={lic.status} />
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-xs">
                <div>
                  <span className="text-slate-400">Application Number</span>
                  <p className="font-semibold text-[#101D32]">
                    {lic.application_number || "Pending"}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">Licence Number</span>
                  <p className="font-semibold text-[#101D32]">
                    {lic.licence_number || "Not issued"}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">Test Date</span>
                  <p className="flex items-center gap-1 font-semibold text-[#101D32]">
                    <CalendarClock className="h-3.5 w-3.5 text-slate-400" />
                    {lic.test_date ? formatShortDate(lic.test_date) : "Not scheduled"}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">Test Result</span>
                  <p className="font-semibold capitalize text-[#101D32]">
                    {lic.test_result.replace(/_/g, " ")}
                  </p>
                </div>
                {lic.issue_date ? (
                  <div>
                    <span className="text-slate-400">Issue Date</span>
                    <p className="font-semibold text-[#101D32]">
                      {formatShortDate(lic.issue_date)}
                    </p>
                  </div>
                ) : null}
                {lic.expiry_date ? (
                  <div>
                    <span className="text-slate-400">Expiry Date</span>
                    <p className="font-semibold text-[#101D32]">
                      {formatShortDate(lic.expiry_date)}
                    </p>
                  </div>
                ) : null}
              </div>

              {lic.notes ? (
                <p className="rounded-xl border border-slate-100 bg-slate-50/60 p-3 text-xs text-slate-600">
                  {lic.notes}
                </p>
              ) : null}
            </StudentCard>
          ))}
        </div>
      )}
    </div>
  );
}
