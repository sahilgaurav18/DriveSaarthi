"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import {
  formatDateShort,
  formatINR,
  getTodayISO,
} from "@/services/owner-mock.service";
import { paymentService } from "@/services/payment.service";
import { PaymentMode, PaymentRecord, PaymentStatus } from "@/types/owner";
import { ConfirmDialog } from "../ConfirmDialog";
import { ModalShell } from "../ModalShell";
import { useOwnerStore } from "../OwnerStoreProvider";
import { StatusPill } from "../StatusPill";

const inputCls =
  "mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

export function PaymentsModule() {
  const {
    dataSource,
    payments,
    students,
    settings,
    globalSearch,
    getStudentBalance,
    recordPayment,
    updatePayment,
    deletePayment,
    pushToast,
    refreshFromBackend,
  } = useOwnerStore();

  const [tab, setTab] = useState<"transactions" | "balances">("transactions");
  const [search, setSearch] = useState("");
  const [modeFilter, setModeFilter] = useState<"All" | PaymentMode>("All");
  const [statusFilter, setStatusFilter] = useState<"All" | PaymentStatus>("All");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<PaymentRecord | null>(null);
  const [receiptPayment, setReceiptPayment] = useState<PaymentRecord | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adjustTarget, setAdjustTarget] = useState<PaymentRecord | null>(null);
  const [adjType, setAdjType] = useState<"refund" | "reversal" | "correction">("refund");
  const [adjAmount, setAdjAmount] = useState("");
  const [adjReason, setAdjReason] = useState("");
  const [adjSaving, setAdjSaving] = useState(false);
  const [adjHistory, setAdjHistory] = useState<Array<{ id: string; adjustment_type: string; amount: string; reason: string; created_at: string }>>([]);

  const [form, setForm] = useState({
    studentId: students[0]?.id ?? "",
    date: getTodayISO(),
    schoolFee: "3500",
    govtFee: "0",
    mode: "UPI" as PaymentMode,
    reference: "",
    notes: "",
  });

  const filteredPayments = useMemo(() => {
    const q = (search || globalSearch).trim().toLowerCase();
    return payments.filter((p) => {
      if (modeFilter !== "All" && p.mode !== modeFilter) return false;
      if (statusFilter !== "All" && p.status !== statusFilter) return false;
      if (!q) return true;
      return `${p.receipt} ${p.student} ${p.course} ${p.mode} ${p.reference ?? ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [payments, search, globalSearch, modeFilter, statusFilter]);

  const totalSchool = payments.reduce((a, p) => a + p.schoolFee, 0);
  const totalGst = payments.reduce((a, p) => a + p.gstAmount, 0);
  const totalGovt = payments.reduce((a, p) => a + p.govtFee, 0);
  const totalPending = students.reduce((a, s) => a + getStudentBalance(s.id).pendingBalance, 0);

  const openRecord = (studentId?: string) => {
    const targetId = studentId || students[0]?.id || "";
    const bal = getStudentBalance(targetId);
    setEditing(null);
    setError(null);
    setForm({
      studentId: targetId,
      date: getTodayISO(),
      schoolFee: String(bal.pendingBalance > 0 ? bal.pendingBalance : 3500),
      govtFee: "0",
      mode: "UPI",
      reference: "",
      notes: "",
    });
    setFormOpen(true);
  };

  const openEdit = (p: PaymentRecord) => {
    setEditing(p);
    setError(null);
    setForm({
      studentId: p.studentId,
      date: p.date,
      schoolFee: String(p.schoolFee),
      govtFee: String(p.govtFee),
      mode: p.mode,
      reference: p.reference ?? "",
      notes: p.notes ?? "",
    });
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing && !students.some((s) => s.id === form.studentId)) {
      return setError("Please add or select a student before recording a payment.");
    }
    const fee = Number(form.schoolFee);
    if (!fee || fee <= 0) return setError("Enter a valid school fee amount.");
    if (editing) {
      updatePayment(editing.id, {
        date: form.date,
        schoolFee: fee,
        govtFee: Math.max(0, Number(form.govtFee) || 0),
        mode: form.mode,
        reference: form.reference.trim(),
        notes: form.notes.trim(),
      });
    } else {
      const rec = recordPayment({
        studentId: form.studentId,
        date: form.date,
        schoolFee: fee,
        govtFee: Math.max(0, Number(form.govtFee) || 0),
        mode: form.mode,
        reference: form.reference.trim(),
        notes: form.notes.trim(),
      });
      setReceiptPayment(rec);
    }
    setFormOpen(false);
  };

  const deleteTarget = payments.find((p) => p.id === deleteId);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-slate-900">
            Payment Management &amp; Receipts
          </h1>
          <p className="text-xs text-slate-500">
            Track school fees, GST ({settings.gstRate}%), separate govt/RTO fees &amp; printable receipts
          </p>
        </div>
        <button
          type="button"
          onClick={() => openRecord()}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          <Plus className="h-3.5 w-3.5" /> Record Payment
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-medium text-slate-500">School Fees Collected</p>
          <p className="mt-1 text-xl font-bold text-slate-900">{formatINR(totalSchool)}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-medium text-slate-500">GST Collected</p>
          <p className="mt-1 text-xl font-bold text-indigo-700">{formatINR(totalGst)}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-medium text-slate-500">Govt / RTO Fees</p>
          <p className="mt-1 text-xl font-bold text-teal-700">{formatINR(totalGovt)}</p>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4">
          <p className="text-[11px] font-medium text-rose-700">Outstanding Dues</p>
          <p className="mt-1 text-xl font-bold text-rose-700">{formatINR(totalPending)}</p>
        </div>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setTab("transactions")}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold ${
                tab === "transactions" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
              }`}
            >
              Transactions ({payments.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("balances")}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold ${
                tab === "balances" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
              }`}
            >
              Student Balances ({students.length})
            </button>
          </div>

          {tab === "transactions" && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search receipt, student..."
                  className="h-8 w-48 rounded-lg border border-slate-200 bg-[#F6F7F9] pl-8 pr-2.5 text-xs outline-none focus:border-indigo-400 focus:bg-white"
                />
              </div>
              <select value={modeFilter} onChange={(e) => setModeFilter(e.target.value as typeof modeFilter)} className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs">
                <option value="All">All Modes</option>
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Card">Card</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </select>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs">
                <option value="All">All Status</option>
                <option value="Paid">Paid</option>
                <option value="Part Paid">Part Paid</option>
                <option value="Pending">Pending</option>
              </select>
            </div>
          )}
        </div>

        {tab === "transactions" ? (
          <div className="mt-3.5 overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-3.5 py-2.5">Receipt</th>
                  <th className="px-3.5 py-2.5">Date</th>
                  <th className="px-3.5 py-2.5">Student</th>
                  <th className="px-3.5 py-2.5 text-right">School Fee</th>
                  <th className="px-3.5 py-2.5 text-right">GST</th>
                  <th className="px-3.5 py-2.5 text-right">Govt Fee</th>
                  <th className="px-3.5 py-2.5">Mode</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPayments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/80">
                    <td className="px-3.5 py-2.5 font-mono font-semibold text-slate-900">{p.receipt}</td>
                    <td className="px-3.5 py-2.5 text-slate-600">{formatDateShort(p.date)}</td>
                    <td className="px-3.5 py-2.5 font-semibold text-slate-900">{p.student}<p className="text-[10px] font-normal text-slate-500">{p.course}</p></td>
                    <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums">{formatINR(p.schoolFee)}</td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums text-slate-600">{formatINR(p.gstAmount)}</td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums text-slate-600">{formatINR(p.govtFee)}</td>
                    <td className="px-3.5 py-2.5 text-slate-700">{p.mode}</td>
                    <td className="px-3.5 py-2.5"><StatusPill label={p.status} /></td>
                    <td className="whitespace-nowrap px-3.5 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" onClick={() => setReceiptPayment(p)} title="Print receipt" className="cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-indigo-50 hover:text-indigo-700"><Printer className="h-3.5 w-3.5" /></button>
                        {dataSource === "api" ? (
                          <button
                            type="button"
                            onClick={() => {
                              setAdjustTarget(p);
                              setAdjAmount(String(p.schoolFee));
                              setAdjReason("");
                              setAdjType("refund");
                              setAdjHistory([]);
                              void paymentService.listAdjustments(p.id).then(setAdjHistory).catch(() => {});
                            }}
                            title="Refund / Adjustment Audit"
                            className="cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-amber-50 hover:text-amber-700"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        ) : (
                          <>
                            <button type="button" onClick={() => openEdit(p)} title="Edit" className="cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"><Pencil className="h-3.5 w-3.5" /></button>
                            <button type="button" onClick={() => setDeleteId(p.id)} title="Delete" className="cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-3.5 w-3.5" /></button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mt-3.5 overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-3.5 py-2.5">Student</th>
                  <th className="px-3.5 py-2.5">Course</th>
                  <th className="px-3.5 py-2.5 text-right">Total Fee</th>
                  <th className="px-3.5 py-2.5 text-right">Paid</th>
                  <th className="px-3.5 py-2.5 text-right">Pending Balance</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((s) => {
                  const bal = getStudentBalance(s.id);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/80">
                      <td className="px-3.5 py-2.5 font-semibold text-slate-900">{s.name}</td>
                      <td className="px-3.5 py-2.5 text-slate-600">{s.course}</td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums">{formatINR(bal.totalFee)}</td>
                      <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums text-teal-700">{formatINR(bal.paidSchoolFee)}</td>
                      <td className={`px-3.5 py-2.5 text-right font-bold tabular-nums ${bal.pendingBalance > 0 ? "text-rose-600" : "text-slate-400"}`}>{formatINR(bal.pendingBalance)}</td>
                      <td className="px-3.5 py-2.5"><StatusPill label={bal.feeStatus} /></td>
                      <td className="px-3.5 py-2.5 text-right">
                        {bal.pendingBalance > 0 && (
                          <button type="button" onClick={() => openRecord(s.id)} className="cursor-pointer rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700">
                            Collect Due
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Record / Edit Modal */}
      <ModalShell open={formOpen} onClose={() => setFormOpen(false)} title={editing ? `Edit Payment (${editing.receipt})` : "Record Payment"}>
        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          {error && (
            <p className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" /> {error}
            </p>
          )}
          {!editing && (
            <div>
              <label className="text-xs font-semibold text-slate-700">Student</label>
              <select
                className={inputCls}
                value={form.studentId}
                onChange={(e) => {
                  const bal = getStudentBalance(e.target.value);
                  setForm({
                    ...form,
                    studentId: e.target.value,
                    schoolFee: String(bal.pendingBalance > 0 ? bal.pendingBalance : 0),
                  });
                }}
              >
                {students.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.course})</option>)}
              </select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-semibold text-slate-700">School Fee (₹) *</label><input type="number" className={inputCls} value={form.schoolFee} onChange={(e) => setForm({ ...form, schoolFee: e.target.value })} /></div>
            <div><label className="text-xs font-semibold text-slate-700">Govt / RTO Fee (₹)</label><input type="number" className={inputCls} value={form.govtFee} onChange={(e) => setForm({ ...form, govtFee: e.target.value })} /></div>
            <div><label className="text-xs font-semibold text-slate-700">Payment Mode</label><select className={inputCls} value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value as PaymentMode })}><option>UPI</option><option>Cash</option><option>Card</option><option>Bank Transfer</option></select></div>
            <div><label className="text-xs font-semibold text-slate-700">Date</label><input type="date" className={inputCls} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
          </div>
          <div><label className="text-xs font-semibold text-slate-700">Reference / Transaction ID</label><input className={inputCls} value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} placeholder="Optional UPI/NEFT ref" /></div>
          <div><label className="text-xs font-semibold text-slate-700">Notes</label><input className={inputCls} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
            GST ({settings.gstRate}%): <strong>{formatINR(Math.round(((Number(form.schoolFee) || 0) * settings.gstRate) / 100))}</strong> • Grand Total:{" "}
            <strong className="text-indigo-700">
              {formatINR((Number(form.schoolFee) || 0) + Math.round(((Number(form.schoolFee) || 0) * settings.gstRate) / 100) + (Number(form.govtFee) || 0))}
            </strong>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="h-9 cursor-pointer rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700">Cancel</button>
            <button type="submit" className="h-9 cursor-pointer rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-indigo-700">Save Payment</button>
          </div>
        </form>
      </ModalShell>

      {/* Printable Receipt Modal */}
      <ModalShell
        open={Boolean(receiptPayment)}
        onClose={() => setReceiptPayment(null)}
        title="Payment Receipt"
        subtitle={receiptPayment?.receipt}
      >
        {receiptPayment && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 text-xs">
              <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">{settings.schoolName}</h3>
                  <p className="text-[11px] text-slate-500">{settings.address}, {settings.city}</p>
                  <p className="text-[11px] text-slate-500">Phone: {settings.phone} • GSTIN: {settings.gstNumber}</p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-sm font-bold text-indigo-700">{receiptPayment.receipt}</p>
                  <p className="text-[11px] text-slate-500">{formatDateShort(receiptPayment.date)}</p>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <div><p className="text-[10px] uppercase text-slate-400">Received From</p><p className="font-semibold text-slate-900">{receiptPayment.student}</p></div>
                <div><p className="text-[10px] uppercase text-slate-400">Course</p><p className="font-semibold text-slate-900">{receiptPayment.course}</p></div>
                <div><p className="text-[10px] uppercase text-slate-400">Mode</p><p className="font-semibold text-slate-900">{receiptPayment.mode}</p></div>
                <div><p className="text-[10px] uppercase text-slate-400">Reference</p><p className="font-mono text-slate-700">{receiptPayment.reference || "—"}</p></div>
              </div>

              <table className="mt-4 w-full border-t border-slate-200 text-xs">
                <tbody className="divide-y divide-slate-100">
                  <tr><td className="py-2 text-slate-600">School Training Fee</td><td className="py-2 text-right font-semibold">{formatINR(receiptPayment.schoolFee)}</td></tr>
                  <tr><td className="py-2 text-slate-600">GST ({receiptPayment.gstRate}%)</td><td className="py-2 text-right font-semibold">{formatINR(receiptPayment.gstAmount)}</td></tr>
                  <tr><td className="py-2 text-slate-600">Government / RTO Fee (Pass-through)</td><td className="py-2 text-right font-semibold">{formatINR(receiptPayment.govtFee)}</td></tr>
                  <tr className="border-t border-slate-300 text-sm font-bold text-slate-900">
                    <td className="py-2.5">Total Paid</td>
                    <td className="py-2.5 text-right">{formatINR(receiptPayment.schoolFee + receiptPayment.gstAmount + receiptPayment.govtFee)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2 print:hidden">
              <button type="button" onClick={() => setReceiptPayment(null)} className="h-9 cursor-pointer rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700">Close</button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Printer className="h-3.5 w-3.5" /> Print Receipt
              </button>
            </div>
          </div>
        )}
      </ModalShell>

      <ModalShell
        open={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title={adjustTarget ? `Adjust Receipt ${adjustTarget.receipt}` : ""}
        subtitle="Completed payments are immutable ? record a refund, reversal, or correction instead."
      >
        {adjustTarget && (
          <div className="space-y-4">
            <form
              className="space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                const amt = Number(adjAmount);
                if (!amt || amt <= 0) return pushToast("error", "Invalid amount", "Enter a positive adjustment amount.");
                if (adjReason.trim().length < 3) return pushToast("error", "Reason required", "Enter a short audit reason.");
                setAdjSaving(true);
                try {
                  await paymentService.createAdjustment(adjustTarget.id, {
                    adjustment_type: adjType,
                    amount: amt,
                    reason: adjReason.trim(),
                  });
                  pushToast("success", "Adjustment recorded", "Invoice balance & audit history updated.");
                  setAdjustTarget(null);
                  await refreshFromBackend();
                } catch (err) {
                  pushToast("error", "Adjustment failed", err instanceof Error ? err.message : "Backend error.");
                } finally {
                  setAdjSaving(false);
                }
              }}
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Type</label>
                  <select className={inputCls} value={adjType} onChange={(e) => setAdjType(e.target.value as typeof adjType)}>
                    <option value="refund">Refund</option>
                    <option value="reversal">Reversal</option>
                    <option value="correction">Correction Note</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Amount (?)</label>
                  <input type="number" step="0.01" className={inputCls} value={adjAmount} onChange={(e) => setAdjAmount(e.target.value)} />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Audit Reason *</label>
                <input className={inputCls} value={adjReason} onChange={(e) => setAdjReason(e.target.value)} placeholder="e.g., Duplicate payment refunded via UPI" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setAdjustTarget(null)} className="h-9 cursor-pointer rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700">Cancel</button>
                <button type="submit" disabled={adjSaving} className="h-9 cursor-pointer rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">{adjSaving ? "Saving..." : "Record Adjustment"}</button>
              </div>
            </form>
            {adjHistory.length > 0 && (
              <div className="border-t border-slate-200 pt-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Audit History</p>
                <ul className="mt-2 space-y-1.5 text-xs">
                  {adjHistory.map((h) => (
                    <li key={h.id} className="flex items-start justify-between rounded-lg bg-slate-50 px-3 py-2">
                      <div>
                        <span className="font-semibold capitalize text-slate-800">{h.adjustment_type}</span>
                        <p className="text-[11px] text-slate-500">{h.reason}</p>
                      </div>
                      <span className="font-semibold text-rose-600 tabular-nums">{formatINR(Number(h.amount))}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </ModalShell>

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Delete payment record?"
        description={deleteTarget ? `Remove receipt ${deleteTarget.receipt} (${formatINR(deleteTarget.schoolFee)})? Student balance will recalculate automatically.` : ""}
        confirmLabel="Delete Payment"
        onCancel={() => setDeleteId(null)}
        onConfirm={() => {
          if (deleteId) deletePayment(deleteId);
          setDeleteId(null);
        }}
      />
    </div>
  );
}

