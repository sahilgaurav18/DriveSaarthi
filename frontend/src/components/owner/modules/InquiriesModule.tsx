"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  History,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserPlus,
} from "lucide-react";
import { formatDateShort, getTodayISO } from "@/services/owner-mock.service";
import { InquiryRecord, InquiryStatus } from "@/types/owner";
import { ConfirmDialog } from "../ConfirmDialog";
import { ModalShell } from "../ModalShell";
import { useOwnerStore } from "../OwnerStoreProvider";
import { StatusPill } from "../StatusPill";

const inputCls =
  "mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

const STATUSES: InquiryStatus[] = [
  "New",
  "Assigned",
  "In Progress",
  "Responded",
  "Closed",
  "Contacted",
  "Follow-up",
  "Admission Interested",
  "Converted",
  "Lost",
];

export function InquiriesModule() {
  const {
    inquiries,
    courses,
    globalSearch,
    addInquiry,
    updateInquiry,
    addInquiryNote,
    deleteInquiry,
    convertInquiryToStudent,
  } = useOwnerStore();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | InquiryStatus>("All");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<InquiryRecord | null>(null);
  const [historyId, setHistoryId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [noteInput, setNoteInput] = useState("");
  const [noteStatus, setNoteStatus] = useState<InquiryStatus>("Responded");
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    courseId: "",
    source: "Walk-in" as InquiryRecord["source"],
    followUpDate: getTodayISO(),
    notes: "",
    status: "New" as InquiryStatus,
  });

  const filtered = useMemo(() => {
    const q = (search || globalSearch).trim().toLowerCase();
    return inquiries.filter((inq) => {
      if (statusFilter !== "All" && inq.status !== statusFilter) return false;
      if (!q) return true;
      return `${inq.name} ${inq.phone} ${inq.courseInterest} ${inq.source} ${inq.notes}`
        .toLowerCase()
        .includes(q);
    });
  }, [inquiries, search, globalSearch, statusFilter]);

  const openAdd = () => {
    setEditing(null);
    setError(null);
    setForm({
      name: "",
      phone: "",
      email: "",
      courseId: courses[0]?.id ?? "",
      source: "Walk-in",
      followUpDate: getTodayISO(),
      notes: "",
      status: "New",
    });
    setFormOpen(true);
  };

  const openEdit = (inq: InquiryRecord) => {
    setEditing(inq);
    setError(null);
    setForm({
      name: inq.name,
      phone: inq.phone,
      email: inq.email,
      courseId: inq.courseId,
      source: inq.source,
      followUpDate: inq.followUpDate,
      notes: inq.notes,
      status: inq.status,
    });
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return setError("Name is required.");
    const digits = form.phone.replace(/\D/g, "");
    if (!/^\d{10}$/.test(digits)) return setError("Enter a valid 10-digit mobile number.");
    const course = courses.find((c) => c.id === form.courseId) ?? courses[0];

    const payload = {
      name: form.name.trim(),
      phone: digits,
      email: form.email.trim(),
      courseId: course?.id ?? "",
      courseInterest: course?.name ?? "Car Learner",
      source: form.source,
      followUpDate: form.followUpDate || getTodayISO(),
      notes: form.notes.trim(),
      status: form.status,
    };

    if (editing) {
      updateInquiry(editing.id, payload, `Details updated (${form.status}).`);
    } else {
      addInquiry(payload);
    }
    setFormOpen(false);
  };

  const historyTarget = inquiries.find((i) => i.id === historyId) ?? null;
  const deleteTarget = inquiries.find((i) => i.id === deleteId);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-slate-900">Inquiry Management</h1>
          <p className="text-xs text-slate-500">
            Track leads, follow-ups, notes, and convert directly into enrolled students
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          <Plus className="h-3.5 w-3.5" /> Add Inquiry
        </button>
      </div>

      {/* Status chips */}
      <div className="flex flex-wrap gap-2">
        {(["All", ...STATUSES] as const).map((st) => {
          const count = st === "All" ? inquiries.length : inquiries.filter((i) => i.status === st).length;
          const active = statusFilter === st;
          return (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {st} <span className="ml-1 text-[10px] opacity-75">({count})</span>
            </button>
          );
        })}
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="relative max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search leads..."
            className="h-8.5 w-full rounded-lg border border-slate-200 bg-[#F6F7F9] pl-8 pr-3 text-xs outline-none focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        <div className="mt-3.5 overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-3.5 py-2.5">Lead</th>
                <th className="px-3.5 py-2.5">Course Interest</th>
                <th className="px-3.5 py-2.5">Source</th>
                <th className="px-3.5 py-2.5">Follow-up</th>
                <th className="px-3.5 py-2.5">Status</th>
                <th className="px-3.5 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3.5 py-10 text-center text-slate-500">
                    No inquiries found.
                  </td>
                </tr>
              ) : (
                filtered.map((inq) => (
                  <tr key={inq.id} className="hover:bg-slate-50/80">
                    <td className="px-3.5 py-2.5">
                      <p className="font-semibold text-slate-900">{inq.name}</p>
                      <p className="font-mono text-[10px] text-slate-500">{inq.phone}</p>
                      {inq.notes && <p className="mt-0.5 max-w-[220px] truncate text-[11px] text-slate-500">{inq.notes}</p>}
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-700">{inq.courseInterest}</td>
                    <td className="px-3.5 py-2.5 text-slate-600">{inq.source}</td>
                    <td className="px-3.5 py-2.5 text-slate-700">{formatDateShort(inq.followUpDate)}</td>
                    <td className="px-3.5 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <StatusPill label={inq.status} />
                        {inq.status !== "Converted" && (
                          <select
                            aria-label={`Change status for ${inq.name}`}
                            value={inq.status}
                            onChange={(e) =>
                              updateInquiry(inq.id, { status: e.target.value as InquiryStatus })
                            }
                            className="rounded border border-slate-200 bg-white px-1 py-0.5 text-[10px]"
                          >
                            {STATUSES.filter((s) => s !== "Converted").map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        )}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        {inq.status !== "Converted" ? (
                          <button
                            type="button"
                            onClick={() => convertInquiryToStudent(inq.id)}
                            title="Convert to Student"
                            className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md bg-teal-600 px-2 text-[10px] font-semibold text-white hover:bg-teal-700"
                          >
                            <UserPlus className="h-3 w-3" /> Convert
                          </button>
                        ) : (
                          <span className="rounded bg-slate-100 px-2 py-1 font-mono text-[10px] text-slate-500">
                            {inq.convertedStudentId ?? "Enrolled"}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setHistoryId(inq.id);
                            setNoteInput("");
                            setNoteStatus(inq.status);
                          }}
                          title="History & Follow-up note"
                          className="cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-700"
                        >
                          <History className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(inq)}
                          title="Edit inquiry"
                          className="cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteId(inq.id)}
                          title="Delete inquiry"
                          className="cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add / Edit Modal */}
      <ModalShell open={formOpen} onClose={() => setFormOpen(false)} title={editing ? "Edit Inquiry" : "Add New Inquiry"}>
        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          {error && (
            <p className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" /> {error}
            </p>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-slate-700">Name *</label>
              <input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Phone *</label>
              <input className={inputCls} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="10-digit mobile" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Email</label>
              <input type="email" className={inputCls} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Course Interest</label>
              <select className={inputCls} value={form.courseId} onChange={(e) => setForm({ ...form, courseId: e.target.value })}>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Source</label>
              <select className={inputCls} value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value as InquiryRecord["source"] })}>
                <option>Walk-in</option>
                <option>Phone</option>
                <option>Website</option>
                <option>Referral</option>
                <option>WhatsApp</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Follow-up Date</label>
              <input type="date" className={inputCls} value={form.followUpDate} onChange={(e) => setForm({ ...form, followUpDate: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-700">Status</label>
            <select className={inputCls} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as InquiryStatus })}>
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-700">Notes</label>
            <textarea rows={2} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="h-9 cursor-pointer rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50">Cancel</button>
            <button type="submit" className="h-9 cursor-pointer rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-indigo-700">Save Inquiry</button>
          </div>
        </form>
      </ModalShell>

      {/* History & Follow-up Note Modal */}
      <ModalShell
        open={Boolean(historyTarget)}
        onClose={() => setHistoryId(null)}
        title={historyTarget ? `Inquiry History — ${historyTarget.name}` : ""}
        subtitle={historyTarget ? `${historyTarget.phone} • ${historyTarget.courseInterest}` : ""}
      >
        {historyTarget && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!noteInput.trim()) return;
                addInquiryNote(
                  historyTarget.id,
                  noteInput.trim(),
                  isInternalNote ? undefined : noteStatus,
                  isInternalNote,
                );
                setNoteInput("");
              }}
              className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5"
            >
              <label className="text-xs font-semibold text-slate-700">
                {isInternalNote ? "Add Internal Note" : "Reply to Student"}
              </label>
              <textarea
                rows={2}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder={
                  isInternalNote
                    ? "Staff-only note..."
                    : "Write a response visible in the Student Portal..."
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-500"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-1.5 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      checked={isInternalNote}
                      onChange={(e) => setIsInternalNote(e.target.checked)}
                    />
                    Keep internal
                  </label>
                  {!isInternalNote && (
                    <select
                      value={noteStatus}
                      onChange={(e) => setNoteStatus(e.target.value as InquiryStatus)}
                      aria-label="Reply status"
                      className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                    >
                      {STATUSES.filter((s) => s !== "Converted").map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  )}
                </div>
                <button type="submit" className="h-8 cursor-pointer rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-indigo-700">
                  {isInternalNote ? "Save Note" : "Send Reply"}
                </button>
              </div>
            </form>

            <ul className="space-y-2.5">
              {historyTarget.history.map((h) => (
                <li key={h.id} className="rounded-lg border border-slate-200 bg-white p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <StatusPill label={h.status} />
                    <span className="text-[10px] text-slate-400">{h.date}</span>
                  </div>
                  <p className="mt-1.5 text-slate-700">{h.note}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </ModalShell>

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Delete inquiry?"
        description={deleteTarget ? `Remove ${deleteTarget.name}'s inquiry permanently from demo state?` : ""}
        confirmLabel="Delete"
        onCancel={() => setDeleteId(null)}
        onConfirm={() => {
          if (deleteId) deleteInquiry(deleteId);
          setDeleteId(null);
        }}
      />
    </div>
  );
}

