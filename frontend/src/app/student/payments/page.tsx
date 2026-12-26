"use client";

import React, { useMemo, useState } from "react";
import { Printer } from "lucide-react";
import { ModalShell } from "@/components/owner/ModalShell";
import { useOwnerStore } from "@/components/owner/OwnerStoreProvider";
import { StatusPill } from "@/components/owner/StatusPill";
import { getMockSession } from "@/services/auth.service";
import { formatDateShort, formatINR } from "@/services/owner-mock.service";
import { PaymentRecord } from "@/types/owner";

export default function StudentPaymentsPage() {
  const { students, payments, settings, getStudentBalance } = useOwnerStore();
  const session = typeof window !== "undefined" ? getMockSession() : null;
  const me = useMemo(
    () =>
      students.find((s) => s.email.toLowerCase() === (session?.email ?? "").toLowerCase()) ??
      students[0],
    [students, session]
  );

  const [receipt, setReceipt] = useState<PaymentRecord | null>(null);
  if (!me) return null;

  const bal = getStudentBalance(me.id);
  const myPayments = payments.filter((p) => p.studentId === me.id);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-bold text-slate-900">My Payments &amp; Receipts</h1>
        <p className="text-xs text-slate-500">
          Transparent breakdown of school tuition, GST, and government RTO fees.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] text-slate-500">Course Fee</p>
          <p className="mt-1 text-xl font-bold text-slate-900">{formatINR(bal.totalFee)}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] text-slate-500">Paid (School Fee)</p>
          <p className="mt-1 text-xl font-bold text-teal-700">{formatINR(bal.paidSchoolFee)}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] text-slate-500">Pending Balance</p>
          <p className={`mt-1 text-xl font-bold ${bal.pendingBalance > 0 ? "text-rose-600" : "text-teal-700"}`}>
            {formatINR(bal.pendingBalance)}
          </p>
        </div>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-bold text-slate-900">Receipt History ({myPayments.length})</h2>
        <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead className="bg-slate-50 text-[10px] font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-3.5 py-2.5">Receipt</th>
                <th className="px-3.5 py-2.5">Date</th>
                <th className="px-3.5 py-2.5 text-right">School Fee</th>
                <th className="px-3.5 py-2.5 text-right">GST</th>
                <th className="px-3.5 py-2.5 text-right">Govt Fee</th>
                <th className="px-3.5 py-2.5">Mode</th>
                <th className="px-3.5 py-2.5">Status</th>
                <th className="px-3.5 py-2.5 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {myPayments.length === 0 ? (
                <tr><td colSpan={8} className="px-3.5 py-8 text-center text-slate-400">No payments recorded yet.</td></tr>
              ) : myPayments.map((p) => (
                <tr key={p.id}>
                  <td className="px-3.5 py-2.5 font-mono font-semibold text-slate-900">{p.receipt}</td>
                  <td className="px-3.5 py-2.5 text-slate-600">{formatDateShort(p.date)}</td>
                  <td className="px-3.5 py-2.5 text-right font-semibold">{formatINR(p.schoolFee)}</td>
                  <td className="px-3.5 py-2.5 text-right text-slate-500">{formatINR(p.gstAmount)}</td>
                  <td className="px-3.5 py-2.5 text-right text-slate-500">{formatINR(p.govtFee)}</td>
                  <td className="px-3.5 py-2.5">{p.mode}</td>
                  <td className="px-3.5 py-2.5"><StatusPill label={p.status} /></td>
                  <td className="px-3.5 py-2.5 text-right">
                    <button type="button" onClick={() => setReceipt(p)} className="cursor-pointer rounded p-1.5 text-slate-500 hover:bg-indigo-50 hover:text-indigo-700">
                      <Printer className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <ModalShell open={Boolean(receipt)} onClose={() => setReceipt(null)} title="Payment Receipt" subtitle={receipt?.receipt}>
        {receipt && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-slate-200 p-4">
              <div className="flex justify-between border-b border-slate-200 pb-3">
                <div>
                  <p className="text-sm font-bold text-slate-900">{settings.schoolName}</p>
                  <p className="text-[11px] text-slate-500">{settings.address}, {settings.city}</p>
                </div>
                <div className="text-right">
                  <p className="font-mono font-bold text-indigo-700">{receipt.receipt}</p>
                  <p className="text-[11px] text-slate-500">{formatDateShort(receipt.date)}</p>
                </div>
              </div>
              <dl className="mt-3 space-y-1.5">
                <div className="flex justify-between"><dt className="text-slate-500">School Fee</dt><dd className="font-semibold">{formatINR(receipt.schoolFee)}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">GST ({receipt.gstRate}%)</dt><dd>{formatINR(receipt.gstAmount)}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Govt / RTO Fee</dt><dd>{formatINR(receipt.govtFee)}</dd></div>
                <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold"><dt>Total Paid</dt><dd>{formatINR(receipt.schoolFee + receipt.gstAmount + receipt.govtFee)}</dd></div>
              </dl>
            </div>
            <div className="flex justify-end gap-2 print:hidden">
              <button type="button" onClick={() => setReceipt(null)} className="h-8 cursor-pointer rounded-lg border border-slate-200 px-3 font-semibold">Close</button>
              <button type="button" onClick={() => window.print()} className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-slate-900 px-3 font-semibold text-white"><Printer className="h-3.5 w-3.5" /> Print</button>
            </div>
          </div>
        )}
      </ModalShell>
    </div>
  );
}

