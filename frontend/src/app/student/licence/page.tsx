"use client";

import React, { useMemo } from "react";
import { AlertTriangle, FileBadge } from "lucide-react";
import { useOwnerStore } from "@/components/owner/OwnerStoreProvider";
import { StatusPill } from "@/components/owner/StatusPill";
import { getMockSession } from "@/services/auth.service";
import { daysUntil, formatDateShort } from "@/services/owner-mock.service";

export default function StudentLicencePage() {
  const { students, licences, settings } = useOwnerStore();
  const session = typeof window !== "undefined" ? getMockSession() : null;
  const me = useMemo(
    () =>
      students.find((s) => s.email.toLowerCase() === (session?.email ?? "").toLowerCase()) ??
      students[0],
    [students, session]
  );

  if (!me) return null;
  const myLicence = licences.find((l) => l.studentId === me.id);
  const expDays = myLicence?.expiryDate ? daysUntil(myLicence.expiryDate) : 9999;

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h1 className="text-lg font-bold text-slate-900">Licence Status</h1>
        <p className="text-xs text-slate-500">
          Driving tests are generally eligible {settings.llMinTestDays}+ days after LL issue; LL expires after {settings.llExpiryMonths} months.
        </p>
      </div>

      {!myLicence ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          <FileBadge className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 font-semibold text-slate-700">No licence application recorded yet.</p>
          <p className="mt-1">Contact the school desk to submit your LL documents.</p>
        </div>
      ) : (
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Application {myLicence.applicationNumber}
              </p>
              <h2 className="mt-0.5 text-base font-bold text-slate-900">
                {myLicence.licenceType} Licence Tracking
              </h2>
            </div>
            <StatusPill label={myLicence.status} />
          </div>

          {myLicence.expiryDate && expDays <= 30 && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <span>
                {expDays < 0
                  ? `Your learner's licence expired ${Math.abs(expDays)} days ago.`
                  : `Reminder: Your licence expires in ${expDays} days (${formatDateShort(myLicence.expiryDate)}).`}
              </span>
            </div>
          )}

          <dl className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 text-xs sm:grid-cols-2">
            <div><dt className="text-slate-500">LL Number</dt><dd className="font-mono font-semibold text-slate-900">{myLicence.llNumber || "Pending"}</dd></div>
            <div><dt className="text-slate-500">DL Number</dt><dd className="font-mono font-semibold text-teal-700">{myLicence.dlNumber || "Pending"}</dd></div>
            <div><dt className="text-slate-500">Application Date</dt><dd className="font-semibold text-slate-800">{formatDateShort(myLicence.applicationDate)}</dd></div>
            <div><dt className="text-slate-500">LL Issued</dt><dd className="font-semibold text-slate-800">{formatDateShort(myLicence.llIssuedDate)}</dd></div>
            <div><dt className="text-slate-500">Driving Test Date</dt><dd className="font-semibold text-indigo-700">{myLicence.testDate ? `${formatDateShort(myLicence.testDate)} • ${myLicence.testSlot}` : "Not scheduled"}</dd></div>
            <div><dt className="text-slate-500">Expiry Date</dt><dd className="font-semibold text-slate-800">{formatDateShort(myLicence.expiryDate)}</dd></div>
          </dl>

          {myLicence.notes && (
            <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">{myLicence.notes}</p>
          )}
        </section>
      )}
    </div>
  );
}

