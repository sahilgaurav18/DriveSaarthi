"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Archive, Pencil, Plus, Search, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import {
  ExpenseCategoryApi,
  ExpenseReadApi,
  expenseService,
  ExpenseSummaryApi,
} from "@/services/expense.service";
import { formatDateShort, formatINR, getTodayISO } from "@/services/owner-mock.service";
import { BackendPaymentMethod } from "@/types/api";
import { ConfirmDialog } from "../ConfirmDialog";
import { ModalShell } from "../ModalShell";
import { useOwnerStore } from "../OwnerStoreProvider";

const inputCls =
  "mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

const CATEGORIES: ExpenseCategoryApi[] = [
  "fuel",
  "maintenance",
  "salary",
  "rent",
  "insurance",
  "utilities",
  "marketing",
  "rto",
  "other",
];

export function ExpensesModule() {
  const { dataSource, pushToast } = useOwnerStore();

  const [expenses, setExpenses] = useState<ExpenseReadApi[]>([]);
  const [summary, setSummary] = useState<ExpenseSummaryApi | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | ExpenseCategoryApi>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseReadApi | null>(null);
  const [archiveId, setArchiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const requestIdRef = useRef(0);
  const lastToastErrorRef = useRef<string | null>(null);

  const [form, setForm] = useState({
    category: "fuel" as ExpenseCategoryApi,
    description: "",
    amount: "",
    payment_method: "upi" as BackendPaymentMethod,
    expense_date: getTodayISO(),
    reference_number: "",
    notes: "",
  });

  const loadData = useCallback(async () => {
    if (dataSource !== "api") return;
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setLoadError(null);
    try {
      const [listRes, sumRes] = await Promise.all([
        expenseService.list({
          page_size: 100,
          category: categoryFilter === "all" ? undefined : categoryFilter,
          search: search.trim() || undefined,
        }),
        expenseService.summary(),
      ]);
      if (reqId !== requestIdRef.current) return;
      lastToastErrorRef.current = null;
      setExpenses(listRes.items);
      setSummary(sumRes);
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      const message = err instanceof Error ? err.message : "Backend error.";
      setLoadError(message);
      if (lastToastErrorRef.current !== message) {
        lastToastErrorRef.current = message;
        pushToast("error", "Could not load expenses", message);
      }
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [dataSource, categoryFilter, search, pushToast]);

  useEffect(() => {
    const reqIdSnapshot = requestIdRef;
    void loadData();
    return () => {
      // Invalidate any in-flight request when unmounting (incl. React Strict Mode cleanup) or re-fetching.
      reqIdSnapshot.current += 1;
    };
  }, [loadData]);

  const openAdd = () => {
    setEditing(null);
    setError(null);
    setForm({
      category: "fuel",
      description: "",
      amount: "",
      payment_method: "upi",
      expense_date: getTodayISO(),
      reference_number: "",
      notes: "",
    });
    setFormOpen(true);
  };

  const openEdit = (e: ExpenseReadApi) => {
    setEditing(e);
    setError(null);
    setForm({
      category: e.category,
      description: e.description,
      amount: String(e.amount),
      payment_method: e.payment_method,
      expense_date: e.expense_date,
      reference_number: e.reference_number ?? "",
      notes: e.notes ?? "",
    });
    setFormOpen(true);
  };

  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setError(null);
    if (!form.description.trim()) return setError("Description is required.");
    const amt = Number(form.amount);
    if (!amt || amt <= 0) return setError("Enter a valid positive amount.");
    if (dataSource !== "api") return setError("Sign in with a live backend account to record expenses.");

    setSaving(true);
    try {
      const payload = {
        category: form.category,
        description: form.description.trim(),
        amount: amt,
        payment_method: form.payment_method,
        expense_date: form.expense_date,
        reference_number: form.reference_number.trim() || undefined,
        notes: form.notes.trim() || undefined,
      };
      if (editing) {
        await expenseService.update(editing.id, payload);
        pushToast("success", "Expense updated", "Saved to database.");
      } else {
        await expenseService.create(payload);
        pushToast("success", "Expense recorded", "Saved to database.");
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save expense.");
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async () => {
    if (!archiveId) return;
    try {
      await expenseService.archive(archiveId);
      pushToast("info", "Expense archived", "Preserved for audit history.");
      setArchiveId(null);
      await loadData();
    } catch (err) {
      pushToast("error", "Archive failed", err instanceof Error ? err.message : "Backend error.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-slate-900">Expenses &amp; Operating Balance</h1>
          <p className="text-xs text-slate-500">
            Track fuel, maintenance, salary, rent &amp; RTO costs — Net balance = Verified revenue − Recorded expenses
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          <Plus className="h-3.5 w-3.5" /> Add Expense
        </button>
      </div>

      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>
              <strong>Could not load expenses:</strong> {loadError}
            </span>
          </span>
          <button
            type="button"
            onClick={() => {
              lastToastErrorRef.current = null;
              void loadData();
            }}
            className="h-7 cursor-pointer rounded-md border border-rose-300 bg-white px-2.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
          >
            Retry
          </button>
        </div>
      )}

      {/* Live Financial Summary Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <TrendingUp className="h-4 w-4 text-teal-600" /> Verified Revenue
          </div>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            {formatINR(Number(summary?.verified_revenue ?? 0))}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <TrendingDown className="h-4 w-4 text-rose-600" /> Recorded Expenses
          </div>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            {formatINR(Number(summary?.total_expenses ?? 0))}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Wallet className="h-4 w-4 text-indigo-600" /> Net Operating Balance
          </div>
          <p
            className={`mt-1.5 text-2xl font-bold tabular-nums ${
              Number(summary?.net_operating_balance ?? 0) >= 0 ? "text-teal-700" : "text-rose-600"
            }`}
          >
            {formatINR(Number(summary?.net_operating_balance ?? 0))}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search description, reference..."
            className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs outline-none focus:border-indigo-500 focus:bg-white"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as "all" | ExpenseCategoryApi)}
          className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium capitalize text-slate-700"
        >
          <option value="all">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Category</th>
                <th className="px-4 py-2.5">Description</th>
                <th className="px-4 py-2.5">Mode</th>
                <th className="px-4 py-2.5 text-right">Amount</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">Loading expenses...</td></tr>
              ) : expenses.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">No expenses recorded yet. Click &quot;Add Expense&quot; to log one.</td></tr>
              ) : (
                expenses.map((ex) => (
                  <tr key={ex.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 text-slate-600">{formatDateShort(ex.expense_date)}</td>
                    <td className="px-4 py-2.5"><span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold capitalize text-slate-700">{ex.category}</span></td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{ex.description}</td>
                    <td className="px-4 py-2.5 uppercase text-slate-500">{ex.payment_method.replace("_", " ")}</td>
                    <td className="px-4 py-2.5 text-right font-semibold text-slate-900 tabular-nums">{formatINR(Number(ex.amount))}</td>
                    <td className="px-4 py-2.5 text-right">
                      <button type="button" onClick={() => openEdit(ex)} className="cursor-pointer rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900" title="Edit"><Pencil className="h-3.5 w-3.5" /></button>
                      <button type="button" onClick={() => setArchiveId(ex.id)} className="cursor-pointer rounded p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-600" title="Archive"><Archive className="h-3.5 w-3.5" /></button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ModalShell open={formOpen} onClose={() => setFormOpen(false)} title={editing ? "Edit Expense" : "Record Expense"}>
        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          {error && (
            <p className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" /> {error}
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700">Category *</label>
              <select className={`${inputCls} capitalize`} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as ExpenseCategoryApi })}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Amount (₹) *</label>
              <input type="number" step="0.01" className={inputCls} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="0.00" />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-700">Description *</label>
            <input className={inputCls} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="e.g., Monthly office rent" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700">Payment Method</label>
              <select className={inputCls} value={form.payment_method} onChange={(e) => setForm({ ...form, payment_method: e.target.value as BackendPaymentMethod })}>
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="card">Card</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="cheque">Cheque</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Date *</label>
              <input type="date" className={inputCls} value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-700">Reference / Bill No.</label>
            <input className={inputCls} value={form.reference_number} onChange={(e) => setForm({ ...form, reference_number: e.target.value })} placeholder="Optional" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="h-9 cursor-pointer rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700">Cancel</button>
            <button type="submit" disabled={saving} className="h-9 cursor-pointer rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">{saving ? "Saving..." : "Save Expense"}</button>
          </div>
        </form>
      </ModalShell>

      <ConfirmDialog
        open={Boolean(archiveId)}
        title="Archive expense?"
        description="This removes it from active operating totals while preserving the audit record."
        confirmLabel="Archive"
        onCancel={() => setArchiveId(null)}
        onConfirm={() => void handleArchive()}
      />
    </div>
  );
}

