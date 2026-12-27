"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  CreditCard,
  FileText,
  Printer,
  Receipt,
  ShieldCheck,
  X,
} from "lucide-react";
import { studentService } from "@/services/student.service";
import { useStudentData } from "@/components/student/StudentDataProvider";
import {
  EmptyStateCard,
  PaymentStatusBadge,
  StudentCard,
  StudentLoadingSkeleton,
  StudentPageHeader,
  formatDateTime,
  formatINR,
  formatShortDate,
} from "@/components/student/StudentUi";
import { StudentPaymentReceiptApi } from "@/types/api";

export default function StudentPaymentsPage() {
  const { overview, loading, refreshing, refresh } = useStudentData();
  const [receipt, setReceipt] = useState<StudentPaymentReceiptApi | null>(null);
  const [receiptLoadingId, setReceiptLoadingId] = useState<string | null>(null);
  const [receiptError, setReceiptError] = useState<string | null>(null);

  const openReceipt = async (paymentId: string) => {
    setReceiptLoadingId(paymentId);
    setReceiptError(null);
    try {
      const data = await studentService.getMyReceipt(paymentId);
      setReceipt(data);
    } catch (err) {
      setReceiptError(
        err instanceof Error ? err.message : "Could not load payment receipt."
      );
    } finally {
      setReceiptLoadingId(null);
    }
  };

  if (loading && !overview) return <StudentLoadingSkeleton />;

  const summary = overview?.payment_summary;
  const invoices = overview?.invoices ?? [];
  const payments = overview?.payments ?? [];

  return (
    <div className="space-y-6">
      <StudentPageHeader
        eyebrow="Billing & Receipts"
        title="Payments & Transactions"
        description="Authoritative course fee invoices, GST breakdowns, verified payment records, and printable receipts."
        onRefresh={() => void refresh()}
        refreshing={refreshing}
      />

      {receiptError ? (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{receiptError}</span>
        </div>
      ) : null}

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StudentCard className="p-5">
          <p className="text-xs font-semibold text-slate-500">Total Course Fee</p>
          <p className="mt-1.5 font-[family-name:var(--font-heading)] text-2xl font-bold tabular-nums text-[#101D32]">
            {formatINR(summary?.total_billed)}
          </p>
          <p className="mt-1 text-xs text-slate-400">Across active invoices</p>
        </StudentCard>
        <StudentCard className="p-5">
          <p className="text-xs font-semibold text-emerald-700">Amount Paid</p>
          <p className="mt-1.5 font-[family-name:var(--font-heading)] text-2xl font-bold tabular-nums text-emerald-700">
            {formatINR(summary?.total_paid)}
          </p>
          <p className="mt-1 text-xs text-emerald-600/80">Verified on backend</p>
        </StudentCard>
        <StudentCard className="p-5">
          <p className="text-xs font-semibold text-amber-700">Remaining Balance</p>
          <p className="mt-1.5 font-[family-name:var(--font-heading)] text-2xl font-bold tabular-nums text-amber-700">
            {formatINR(summary?.outstanding_balance)}
          </p>
          <p className="mt-1 text-xs text-amber-600/80">
            {summary?.pending_invoices_count ?? 0} pending invoice
            {summary?.pending_invoices_count === 1 ? "" : "s"}
          </p>
        </StudentCard>
        <StudentCard className="p-5">
          <p className="text-xs font-semibold text-rose-700">Overdue Amount</p>
          <p className="mt-1.5 font-[family-name:var(--font-heading)] text-2xl font-bold tabular-nums text-rose-700">
            {formatINR(summary?.overdue_amount)}
          </p>
          <p className="mt-1 text-xs text-slate-400">Past invoice due date</p>
        </StudentCard>
      </div>

      {/* Verification notice */}
      <div className="flex items-start gap-3 rounded-2xl border border-blue-100 bg-blue-50/70 px-4 py-3.5 text-xs text-blue-900">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
        <p>
          <strong>Authoritative Payment Verification:</strong> Enrollments are marked{" "}
          <strong>Paid</strong> and <strong>Active</strong> only after your driving school verifies
          the payment on the backend (UPI, cash, bank transfer, card, or cheque). To submit a
          payment reference or request assistance, contact your school via Support &amp; Help.
        </p>
      </div>

      {/* Invoices Table */}
      <StudentCard className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-[#2563EB]" />
            <h2 className="text-base font-bold text-[#101D32]">Invoices ({invoices.length})</h2>
          </div>
        </div>
        {invoices.length === 0 ? (
          <div className="p-6">
            <EmptyStateCard
              icon={FileText}
              title="No invoices issued yet"
              description="Invoices appear here automatically when you enroll in a driving course."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-6 py-3">Invoice</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3 text-right">Subtotal / GST</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-6 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3.5">
                      <p className="font-semibold text-[#101D32]">{inv.invoice_number}</p>
                      {inv.notes ? (
                        <p className="mt-0.5 max-w-xs truncate text-[11px] text-slate-500">
                          {inv.notes}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {inv.due_date ? formatShortDate(inv.due_date) : "—"}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-slate-600">
                      {formatINR(inv.subtotal)}
                      <span className="block text-[10px] text-slate-400">
                        Tax: {formatINR(inv.tax_amount)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-[#101D32]">
                      {formatINR(inv.total_amount)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-medium tabular-nums text-emerald-700">
                      {formatINR(inv.amount_paid)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-amber-700">
                      {formatINR(inv.balance_due)}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <PaymentStatusBadge status={inv.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </StudentCard>

      {/* Transactions / Payments History */}
      <StudentCard className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-[#0F766E]" />
            <h2 className="text-base font-bold text-[#101D32]">
              Payment Transactions ({payments.length})
            </h2>
          </div>
        </div>
        {payments.length === 0 ? (
          <div className="p-6">
            <EmptyStateCard
              icon={CreditCard}
              title="No payment transactions yet"
              description="Once your driving school verifies a payment, your receipt and transaction reference will appear here."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-6 py-3">Receipt #</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-6 py-3 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3.5 font-semibold text-[#101D32]">
                      {p.receipt_number}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{formatDateTime(p.paid_at)}</td>
                    <td className="px-4 py-3.5 uppercase text-slate-600">{p.method}</td>
                    <td className="px-4 py-3.5 font-mono text-[11px] text-slate-500">
                      {p.transaction_reference || "—"}
                    </td>
                    <td className="px-4 py-3.5 text-right font-bold tabular-nums text-[#101D32]">
                      {formatINR(p.amount)}
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <PaymentStatusBadge status={p.status} />
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <button
                        type="button"
                        disabled={receiptLoadingId === p.id}
                        onClick={() => void openReceipt(p.id)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#101D32] hover:bg-slate-50 disabled:opacity-60"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        {receiptLoadingId === p.id ? "Loading…" : "View"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </StudentCard>

      {/* Printable Official Receipt Modal */}
      {receipt ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#081827]/60 p-4 backdrop-blur-[2px] print:bg-white print:p-0">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl print:max-w-none print:rounded-none print:border-0 print:shadow-none">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#176B87]">
                  Official Payment Receipt
                </p>
                <h3 className="mt-0.5 text-lg font-bold text-[#101D32]">
                  {receipt.school.name}
                </h3>
                <p className="text-xs text-slate-500">
                  {[receipt.school.address, receipt.school.city].filter(Boolean).join(", ") ||
                    "DriveSaarthi Partner Driving School"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReceipt(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 print:hidden"
                aria-label="Close receipt"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-400">Receipt Number</span>
                <p className="font-bold text-[#101D32]">{receipt.payment.receipt_number}</p>
              </div>
              <div className="text-right">
                <span className="text-slate-400">Payment Date</span>
                <p className="font-semibold text-[#101D32]">
                  {formatDateTime(receipt.payment.paid_at)}
                </p>
              </div>
              <div>
                <span className="text-slate-400">Student</span>
                <p className="font-semibold text-[#101D32]">{receipt.student_name}</p>
                <p className="text-[11px] text-slate-500">ID: {receipt.admission_number}</p>
              </div>
              <div className="text-right">
                <span className="text-slate-400">Payment Method</span>
                <p className="font-semibold uppercase text-[#101D32]">
                  {receipt.payment.method}
                </p>
                {receipt.payment.transaction_reference ? (
                  <p className="font-mono text-[11px] text-slate-500">
                    Ref: {receipt.payment.transaction_reference}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Course</span>
                <span className="font-semibold text-[#101D32]">
                  {receipt.course_name || "Driving Training Fee"}
                </span>
              </div>
              {receipt.invoice ? (
                <div className="mt-1.5 flex justify-between">
                  <span className="text-slate-500">Invoice #</span>
                  <span className="font-medium text-[#101D32]">
                    {receipt.invoice.invoice_number}
                  </span>
                </div>
              ) : null}
              {receipt.payment.base_amount ? (
                <div className="mt-1.5 flex justify-between tabular-nums">
                  <span className="text-slate-500">Base Amount</span>
                  <span>{formatINR(receipt.payment.base_amount)}</span>
                </div>
              ) : null}
              {Number(receipt.payment.cgst_amount ?? 0) > 0 ? (
                <div className="mt-1 flex justify-between tabular-nums text-slate-500">
                  <span>CGST</span>
                  <span>{formatINR(receipt.payment.cgst_amount)}</span>
                </div>
              ) : null}
              {Number(receipt.payment.sgst_amount ?? 0) > 0 ? (
                <div className="mt-1 flex justify-between tabular-nums text-slate-500">
                  <span>SGST</span>
                  <span>{formatINR(receipt.payment.sgst_amount)}</span>
                </div>
              ) : null}
              {Number(receipt.payment.igst_amount ?? 0) > 0 ? (
                <div className="mt-1 flex justify-between tabular-nums text-slate-500">
                  <span>IGST</span>
                  <span>{formatINR(receipt.payment.igst_amount)}</span>
                </div>
              ) : null}
              <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-2.5 text-sm font-bold text-[#101D32]">
                <span>Amount Paid</span>
                <span className="tabular-nums">{formatINR(receipt.payment.amount)}</span>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between gap-3 print:hidden">
              <PaymentStatusBadge status={receipt.payment.status} />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setReceipt(null)}
                  className="cursor-pointer rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#101D32] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163B5E]"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print / Save PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
