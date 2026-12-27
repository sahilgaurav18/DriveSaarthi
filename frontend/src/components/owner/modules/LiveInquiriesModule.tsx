"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, Check, Loader2, MessageSquare, Plus, UserRound } from "lucide-react";
import { getStoredSession } from "@/services/auth.service";
import { courseService } from "@/services/course.service";
import { enquiryService, EnquiryReadApi } from "@/services/enquiry.service";
import { CourseReadApi } from "@/types/api";

const STATUS_OPTIONS = [
  { value: "new", label: "New Enquiry" },
  { value: "follow_up", label: "Follow-up Required" },
  { value: "admission_interested", label: "Admission Interested" },
  { value: "lost", label: "Closed / Lost" },
] as const;

function statusLabel(status: string): string {
  if (status === "contacted" || status === "converted") return "Admission Interested";
  return STATUS_OPTIONS.find((item) => item.value === status)?.label ?? status;
}

export function LiveInquiriesModule() {
  const session = getStoredSession();
  const isOwner = session?.role === "owner";
  const isStaff = session?.role === "staff";
  const [items, setItems] = useState<EnquiryReadApi[]>([]);
  const [approvals, setApprovals] = useState<EnquiryReadApi[]>([]);
  const [courses, setCourses] = useState<CourseReadApi[]>([]);
  const [courseByEnquiry, setCourseByEnquiry] = useState<Record<string, string>>({});
  const [noteByEnquiry, setNoteByEnquiry] = useState<Record<string, string>>({});
  const [internalByEnquiry, setInternalByEnquiry] = useState<Record<string, boolean>>({});
  const [decisionByEnquiry, setDecisionByEnquiry] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [courseId, setCourseId] = useState("");
  const [initialNote, setInitialNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setError("");
    const [enquiries, courseResult, approvalsResult] = await Promise.all([
      enquiryService.list({ page: 1, page_size: 200, include_archived: false }),
      courseService.list({ page: 1, page_size: 200 }),
      isOwner ? enquiryService.listOwnerApprovals() : Promise.resolve([]),
    ]);
    setItems(enquiries.items);
    setCourses(courseResult.items);
    setApprovals(approvalsResult);
  }, [isOwner]);

  useEffect(() => {
    load()
      .catch((err) => setError(err instanceof Error ? err.message : "Unable to load enquiries."))
      .finally(() => setLoading(false));
  }, [load]);

  const visibleItems = items.filter((item) => {
    const query = search.trim().toLowerCase();
    return !query || `${item.full_name} ${item.email ?? ""} ${item.phone} ${item.subject ?? ""} ${item.notes ?? ""}`
      .toLowerCase()
      .includes(query);
  });

  async function createEnquiry(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await enquiryService.create({
        full_name: name.trim(),
        email: email.trim() || null,
        phone: phone.trim(),
        interested_course_id: courseId || null,
        notes: initialNote.trim() || null,
      });
      setName("");
      setEmail("");
      setPhone("");
      setInitialNote("");
      setMessage("Enquiry saved.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save the enquiry.");
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(item: EnquiryReadApi, nextStatus: string) {
    setError("");
    try {
      await enquiryService.update(item.id, { status: nextStatus as EnquiryReadApi["status"] });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update enquiry status.");
    }
  }

  async function addNote(item: EnquiryReadApi) {
    const note = noteByEnquiry[item.id]?.trim();
    if (!note) return;
    setError("");
    try {
      await enquiryService.addNote(item.id, {
        note,
        is_internal: internalByEnquiry[item.id] ?? true,
      });
      setNoteByEnquiry((previous) => ({ ...previous, [item.id]: "" }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to add the enquiry update.");
    }
  }

  async function convert(item: EnquiryReadApi) {
    const selectedCourse = courseByEnquiry[item.id] || item.interested_course_id || "";
    if (!selectedCourse) {
      setError("Select a course before converting this enquiry.");
      return;
    }
    setError("");
    setMessage("");
    try {
      const result = await enquiryService.convert(item.id, { course_id: selectedCourse });
      setMessage(result.message);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to convert the enquiry.");
    }
  }

  async function decideApproval(item: EnquiryReadApi, status: "approved" | "rejected") {
    const decisionNote = decisionByEnquiry[item.id]?.trim();
    if (!decisionNote) {
      setError("Add a decision note before resolving an Owner approval.");
      return;
    }
    try {
      await enquiryService.decideOwnerApproval(item.id, {
        status,
        decision_note: decisionNote,
      });
      setDecisionByEnquiry((previous) => ({ ...previous, [item.id]: "" }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to resolve this approval.");
    }
  }

  return (
    <div className="space-y-5">
      <header>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900">Enquiry Management</h1>
            <p className="mt-1 text-xs text-slate-500">
              Live enquiries, conversation history, Staff responses, and admission conversion.
            </p>
          </div>
          {isOwner && <Link href="/owner/admissions" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700">Admission management</Link>}
        </div>
      </header>

      {error && (
        <p role="alert" className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" /> {error}
        </p>
      )}
      {message && <p role="status" className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-xs text-teal-700">{message}</p>}

      {isOwner && (
        <section className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <h2 className="text-sm font-bold text-amber-950">Sensitive decisions awaiting Owner approval</h2>
          {approvals.length === 0 ? (
            <p className="mt-2 text-xs text-amber-900/70">No pending approvals.</p>
          ) : (
            <div className="mt-3 space-y-3">
              {approvals.map((item) => (
                <article key={item.id} className="rounded-lg border border-amber-200 bg-white p-3">
                  <p className="text-xs font-semibold text-slate-900">{item.subject || item.full_name}</p>
                  <p className="mt-1 text-xs text-slate-600">{item.owner_approval_reason}</p>
                  <textarea
                    aria-label={`Decision note for ${item.subject || item.full_name}`}
                    value={decisionByEnquiry[item.id] ?? ""}
                    onChange={(event) => setDecisionByEnquiry((previous) => ({ ...previous, [item.id]: event.target.value }))}
                    placeholder="Record the decision and reason"
                    className="mt-2 min-h-16 w-full rounded-lg border border-slate-200 p-2 text-xs"
                  />
                  <div className="mt-2 flex justify-end gap-2">
                    <button type="button" onClick={() => decideApproval(item, "rejected")} className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700">Reject</button>
                    <button type="button" onClick={() => decideApproval(item, "approved")} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white">Approve</button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {(isStaff || isOwner) && (
        <form onSubmit={createEnquiry} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
          <input required minLength={2} value={name} onChange={(event) => setName(event.target.value)} placeholder="Student name" className="h-9 rounded-lg border border-slate-200 px-3 text-xs" />
          <input type="tel" required minLength={7} value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="Mobile number" className="h-9 rounded-lg border border-slate-200 px-3 text-xs" />
          <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Email (optional)" className="h-9 rounded-lg border border-slate-200 px-3 text-xs" />
          <select value={courseId} onChange={(event) => setCourseId(event.target.value)} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs">
            <option value="">Course interest</option>
            {courses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}
          </select>
          <div className="flex gap-2">
            <input value={initialNote} onChange={(event) => setInitialNote(event.target.value)} placeholder="Initial note" className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 px-3 text-xs" />
            <button disabled={saving} type="submit" className="inline-flex h-9 items-center gap-1 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white disabled:opacity-60">
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />} Add
            </button>
          </div>
        </form>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-bold">School enquiries</h2>
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, email, phone..." className="h-9 w-full max-w-xs rounded-lg border border-slate-200 px-3 text-xs" />
        </div>

        {loading ? (
          <p className="flex items-center justify-center gap-2 py-10 text-xs text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading live enquiries...</p>
        ) : visibleItems.length === 0 ? (
          <p className="py-10 text-center text-xs text-slate-500">No enquiries found.</p>
        ) : (
          <div className="mt-3 space-y-3">
            {visibleItems.map((item) => (
              <article key={item.id} className="rounded-lg border border-slate-200 p-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{item.subject || item.full_name}</h3>
                    <p className="mt-1 text-xs text-slate-600">{item.full_name} · {item.phone}{item.email ? ` · ${item.email}` : ""}</p>
                    <p className="mt-1 text-[11px] text-slate-500">Created {new Date(item.created_at).toLocaleString()} · {item.source}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="sr-only" htmlFor={`status-${item.id}`}>Enquiry status</label>
                    <select id={`status-${item.id}`} value={item.status} disabled={Boolean(item.converted_student_id) || item.status === "lost" || item.status === "converted"} onChange={(event) => changeStatus(item, event.target.value)} className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs disabled:bg-slate-100">
                      {STATUS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      {item.status === "contacted" && <option value="contacted">Admission Interested</option>}
                      {item.status === "converted" && <option value="converted">Admission Interested</option>}
                    </select>
                    {isStaff && !item.assigned_staff_id && (
                      <button type="button" onClick={async () => { try { await enquiryService.update(item.id, { assigned_staff_id: session?.id ?? null }); await load(); } catch (err) { setError(err instanceof Error ? err.message : "Unable to assign enquiry."); } }} className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2 text-xs font-semibold text-slate-700">
                        <UserRound className="h-3.5 w-3.5" /> Assign to me
                      </button>
                    )}
                  </div>
                </div>

                <details className="mt-3 border-t border-slate-100 pt-3">
                  <summary className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-indigo-700">
                    <MessageSquare className="h-3.5 w-3.5" /> Conversation ({item.follow_up_notes.length})
                  </summary>
                  <ol className="mt-2 space-y-2">
                    {item.follow_up_notes.map((note) => (
                      <li key={note.id} className={`rounded-lg p-2 text-xs ${note.is_internal ? "bg-amber-50 text-amber-950" : "bg-slate-50 text-slate-700"}`}>
                        <span className="mr-2 text-[10px] font-bold uppercase">{note.is_internal ? "Staff only" : "Visible to student"}</span>
                        <span>{note.note}</span>
                        <time className="ml-2 text-[10px] text-slate-400">{new Date(note.created_at).toLocaleString()}</time>
                      </li>
                    ))}
                  </ol>
                  <textarea
                    value={noteByEnquiry[item.id] ?? ""}
                    onChange={(event) => setNoteByEnquiry((previous) => ({ ...previous, [item.id]: event.target.value }))}
                    placeholder="Write a response or internal note"
                    className="mt-3 min-h-16 w-full rounded-lg border border-slate-200 p-2 text-xs"
                  />
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs text-slate-600">
                      <input type="checkbox" checked={internalByEnquiry[item.id] ?? true} onChange={(event) => setInternalByEnquiry((previous) => ({ ...previous, [item.id]: event.target.checked }))} />
                      Private Staff note
                    </label>
                    <button type="button" onClick={() => addNote(item)} className="inline-flex items-center gap-1 rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-semibold text-white">
                      <Check className="h-3.5 w-3.5" /> Save update
                    </button>
                  </div>
                </details>

                {item.converted_student_id ? (
                  <p className="mt-3 text-xs font-semibold text-emerald-700">Admission record created — awaiting school confirmation.</p>
                ) : (
                  <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                    <select aria-label={`Course for ${item.full_name}`} value={courseByEnquiry[item.id] ?? item.interested_course_id ?? ""} onChange={(event) => setCourseByEnquiry((previous) => ({ ...previous, [item.id]: event.target.value }))} className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs">
                      <option value="">Select course</option>
                      {courses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}
                    </select>
                    <button type="button" disabled={item.status !== "admission_interested"} onClick={() => convert(item)} className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">Convert to admission</button>
                  </div>
                )}
                {item.owner_approval_status && <p className="mt-2 text-[11px] text-amber-700">Owner approval: {item.owner_approval_status}</p>}
                <p className="sr-only">{statusLabel(item.status)}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
