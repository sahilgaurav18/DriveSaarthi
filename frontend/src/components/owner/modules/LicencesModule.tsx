"use client";

import React, { useMemo, useState } from "react";
import { AlertCircle, AlertTriangle, Pencil, Plus, Search, Trash2 } from "lucide-react";
import {
  addDaysISO,
  addMonthsISO,
  daysUntil,
  formatDateShort,
  getTodayISO,
  isTestDateEligible,
} from "@/services/owner-mock.service";
import { LicenceRecord, LicenceStatus } from "@/types/owner";
import { ConfirmDialog } from "../ConfirmDialog";
import { ModalShell } from "../ModalShell";
import { useOwnerStore } from "../OwnerStoreProvider";
import { StatusPill } from "../StatusPill";

const inputCls =
  "mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

const STATUSES: LicenceStatus[] = [
  "Not Applied",
  "Applied",
  "Test Scheduled",
  "Approved",
  "Rejected",
];

export function LicencesModule() {
  const { licences, students, settings, globalSearch, addLicence, updateLicence, deleteLicence } = useOwnerStore();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | LicenceStatus>("All");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<LicenceRecord | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    studentId: students[0]?.id ?? "",
    licenceType: "LL" as LicenceRecord["licenceType"],
    applicationNumber: "",
    llNumber: "",
    dlNumber: "",
    applicationDate: getTodayISO(),
    llIssuedDate: "",
    testDate: "",
    testSlot: "10:00 AM",
    dlIssuedDate: "",
    expiryDate: "",
    status: "Applied" as LicenceStatus,
    notes: "",
  });

  const filtered = useMemo(() => {
    const q = (search || globalSearch).trim().toLowerCase();
    return licences.filter((l) => {
      if (statusFilter !== "All" && l.status !== statusFilter) return false;
      if (!q) return true;
      return `${l.student} ${l.applicationNumber} ${l.llNumber} ${l.dlNumber}`.toLowerCase().includes(q);
    });
  }, [licences, search, globalSearch, statusFilter]);

  const expiringSoonCount = licences.filter(
    (l) => l.expiryDate && daysUntil(l.expiryDate) <= 30 && l.status !== "Rejected"
  ).length;

  const openAdd = () => {
    setEditing(null);
    setError(null);
    setForm({
      studentId: students[0]?.id ?? "",
      licenceType: "LL",
      applicationNumber: "",
      llNumber: "",
      dlNumber: "",
      applicationDate: getTodayISO(),
      llIssuedDate: "",
      testDate: "",
      testSlot: "10:00 AM",
      dlIssuedDate: "",
      expiryDate: "",
      status: "Applied",
      notes: "",
    });
    setFormOpen(true);
  };

  const openEdit = (l: LicenceRecord) => {
    setEditing(l);
    setError(null);
    setForm({
      studentId: l.studentId,
      licenceType: l.licenceType,
      applicationNumber: l.applicationNumber,
      llNumber: l.llNumber,
      dlNumber: l.dlNumber,
      applicationDate: l.applicationDate,
      llIssuedDate: l.llIssuedDate,
      testDate: l.testDate,
      testSlot: l.testSlot,
      dlIssuedDate: l.dlIssuedDate,
      expiryDate: l.expiryDate,
      status: l.status,
      notes: l.notes,
    });
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const st = students.find((s) => s.id === form.studentId);
    if (!st) return setError("Please select a student.");
    if (!form.applicationNumber.trim()) return setError("Application number is required.");
    if (form.llIssuedDate && form.testDate) {
      const check = isTestDateEligible(form.llIssuedDate, form.testDate, settings.llMinTestDays);
      if (!check.valid) return setError(check.reason ?? "Invalid driving test date.");
    }
    const payload = {
      studentId: st.id,
      student: st.name,
      licenceType: form.licenceType,
      applicationNumber: form.applicationNumber.trim(),
      llNumber: form.llNumber.trim(),
      dlNumber: form.dlNumber.trim(),
      applicationDate: form.applicationDate,
      llIssuedDate: form.llIssuedDate,
      testDate: form.testDate,
      testSlot: form.testSlot,
      dlIssuedDate: form.dlIssuedDate,
      expiryDate: form.expiryDate,
      status: form.status,
      notes: form.notes.trim(),
    };
    if (editing) updateLicence(editing.id, payload);
    else addLicence(payload);
    setFormOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-slate-900">Licence Management</h1>
          <p className="text-xs text-slate-500">
            Driving tests eligible {settings.llMinTestDays}+ days after LL issue • LL expires in {settings.llExpiryMonths} months
          </p>
        </div>
        <button type="button" onClick={openAdd} className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-indigo-700">
          <Plus className="h-3.5 w-3.5" /> Add Record
        </button>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="text-[11px] text-slate-500">Total Records</p>
          <p className="mt-1 text-xl font-bold text-slate-900">{licences.length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="text-[11px] text-slate-500">Tests Scheduled</p>
          <p className="mt-1 text-xl font-bold text-indigo-700">{licences.filter((l) => l.status === "Test Scheduled").length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="text-[11px] text-slate-500">Approved (DL)</p>
          <p className="mt-1 text-xl font-bold text-teal-700">{licences.filter((l) => l.status === "Approved").length}</p>
        </div>
        <div className={`rounded-xl border p-3.5 ${expiringSoonCount > 0 ? "border-amber-200 bg-amber-50/70" : "border-slate-200 bg-white"}`}>
          <p className="text-[11px] text-amber-800">Expiring in 30 Days</p>
          <p className="mt-1 text-xl font-bold text-amber-800">{expiringSoonCount}</p>
        </div>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search student, app no., LL/DL..." className="h-8.5 w-full rounded-lg border border-slate-200 bg-[#F6F7F9] pl-8 pr-3 text-xs outline-none focus:border-indigo-400 focus:bg-white" />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} className="h-8.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs">
            <option value="All">All Status</option>
            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        <div className="mt-3.5 overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-3.5 py-2.5">Student / Type</th>
                <th className="px-3.5 py-2.5">Application &amp; Numbers</th>
                <th className="px-3.5 py-2.5">Test Schedule</th>
                <th className="px-3.5 py-2.5">Expiry</th>
                <th className="px-3.5 py-2.5">Status</th>
                <th className="px-3.5 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((l) => {
                const expDays = l.expiryDate ? daysUntil(l.expiryDate) : 9999;
                const expiring = l.expiryDate && expDays <= 30 && l.status !== "Rejected";
                return (
                  <tr key={l.id} className="hover:bg-slate-50/80">
                    <td className="px-3.5 py-2.5">
                      <p className="font-semibold text-slate-900">{l.student}</p>
                      <p className="text-[10px] text-slate-500">{l.licenceType} Licence</p>
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-700">
                      <p>{l.applicationNumber}</p>
                      {l.llNumber && <p className="text-[10px] text-slate-500">LL: {l.llNumber}</p>}
                      {l.dlNumber && <p className="text-[10px] text-teal-700">DL: {l.dlNumber}</p>}
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-700">
                      {l.testDate ? `${formatDateShort(l.testDate)} • ${l.testSlot}` : "Not scheduled"}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <span className={`inline-flex items-center gap-1 ${expiring ? "font-semibold text-amber-700" : "text-slate-700"}`}>
                        {expiring && <AlertTriangle className="h-3 w-3" />}
                        {formatDateShort(l.expiryDate)}
                      </span>
                      {expiring && (
                        <p className="text-[10px] font-medium text-amber-700">
                          {expDays < 0 ? `Expired ${Math.abs(expDays)}d ago` : `Due in ${expDays}d`}
                        </p>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5"><StatusPill label={l.status} /></td>
                    <td className="whitespace-nowrap px-3.5 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" onClick={() => openEdit(l)} className="cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"><Pencil className="h-3.5 w-3.5" /></button>
                        <button type="button" onClick={() => setDeleteId(l.id)} className="cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-3.5 w-3.5" /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <ModalShell open={formOpen} onClose={() => setFormOpen(false)} title={editing ? "Edit Licence Record" : "Add Licence Record"} size="lg">
        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          {error && (
            <p className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" /> {error}
            </p>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div><label className="text-xs font-semibold text-slate-700">Student</label><select className={inputCls} value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })}>{students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
            <div><label className="text-xs font-semibold text-slate-700">Licence Type</label><select className={inputCls} value={form.licenceType} onChange={(e) => setForm({ ...form, licenceType: e.target.value as LicenceRecord["licenceType"] })}><option value="LL">Learner&apos;s Licence (LL)</option><option value="DL">Driving Licence (DL)</option><option value="Both">Both (LL + DL)</option></select></div>
            <div><label className="text-xs font-semibold text-slate-700">Application Number *</label><input className={inputCls} value={form.applicationNumber} onChange={(e) => setForm({ ...form, applicationNumber: e.target.value })} placeholder="APP-MH12-..." /></div>
            <div><label className="text-xs font-semibold text-slate-700">Status</label><select className={inputCls} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as LicenceStatus })}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></div>
            <div><label className="text-xs font-semibold text-slate-700">LL Number</label><input className={inputCls} value={form.llNumber} onChange={(e) => setForm({ ...form, llNumber: e.target.value })} /></div>
            <div><label className="text-xs font-semibold text-slate-700">DL Number</label><input className={inputCls} value={form.dlNumber} onChange={(e) => setForm({ ...form, dlNumber: e.target.value })} /></div>
            <div><label className="text-xs font-semibold text-slate-700">Application Date</label><input type="date" className={inputCls} value={form.applicationDate} onChange={(e) => setForm({ ...form, applicationDate: e.target.value })} /></div>
            <div>
              <label className="text-xs font-semibold text-slate-700">LL Issue Date</label>
              <input
                type="date"
                className={inputCls}
                value={form.llIssuedDate}
                onChange={(e) => {
                  const issued = e.target.value;
                  setForm({
                    ...form,
                    llIssuedDate: issued,
                    testDate: form.testDate || (issued ? addDaysISO(issued, settings.llMinTestDays) : ""),
                    expiryDate: form.expiryDate || (issued ? addMonthsISO(issued, settings.llExpiryMonths) : ""),
                  });
                }}
              />
            </div>
            <div><label className="text-xs font-semibold text-slate-700">Driving Test Date</label><input type="date" className={inputCls} value={form.testDate} onChange={(e) => setForm({ ...form, testDate: e.target.value })} /></div>
            <div><label className="text-xs font-semibold text-slate-700">Test Slot</label><input className={inputCls} value={form.testSlot} onChange={(e) => setForm({ ...form, testSlot: e.target.value })} /></div>
            <div><label className="text-xs font-semibold text-slate-700">DL Issue Date</label><input type="date" className={inputCls} value={form.dlIssuedDate} onChange={(e) => setForm({ ...form, dlIssuedDate: e.target.value })} /></div>
            <div><label className="text-xs font-semibold text-slate-700">Expiry Date</label><input type="date" className={inputCls} value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} /></div>
          </div>
          <div><label className="text-xs font-semibold text-slate-700">Notes</label><textarea rows={2} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="h-9 cursor-pointer rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700">Cancel</button>
            <button type="submit" className="h-9 cursor-pointer rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-indigo-700">Save Record</button>
          </div>
        </form>
      </ModalShell>

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Delete licence record?"
        description="This removes the licence tracking record from demo state."
        confirmLabel="Delete"
        onCancel={() => setDeleteId(null)}
        onConfirm={() => {
          if (deleteId) deleteLicence(deleteId);
          setDeleteId(null);
        }}
      />
    </div>
  );
}

