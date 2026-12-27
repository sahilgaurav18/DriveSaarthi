"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { studentService } from "@/services/student.service";
import { StudentReadApi } from "@/types/api";

const ADMISSION_TRANSITIONS: Record<string, string[]> = {
  admission_processing: ["documents_pending", "payment_pending", "admitted", "rejected", "cancelled"],
  documents_pending: ["payment_pending", "admitted", "rejected", "cancelled"],
  payment_pending: ["documents_pending", "admitted", "rejected", "cancelled"],
  admitted: [],
  rejected: [],
  cancelled: [],
};

export function AdmissionManagementModule() {
  const [students, setStudents] = useState<StudentReadApi[]>([]);
  const [targets, setTargets] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setError("");
    const result = await studentService.list({ page: 1, page_size: 200 });
    setStudents(result.items);
  }, []);

  useEffect(() => {
    load()
      .catch((err) => setError(err instanceof Error ? err.message : "Unable to load admissions."))
      .finally(() => setLoading(false));
  }, [load]);

  async function updateAdmission(student: StudentReadApi) {
    const admissionStatus = targets[student.id];
    if (!admissionStatus) return;
    const confirmationNote = notes[student.id]?.trim() ?? "";
    if (!confirmationNote) {
      setError("Record the school's review before changing admission status.");
      return;
    }
    setError("");
    setMessage("");
    setSavingId(student.id);
    try {
      await studentService.updateAdmission(student.id, {
        admission_status: admissionStatus,
        confirmation_note: confirmationNote,
      });
      setMessage(`Admission ${student.admission_number} updated.`);
      setTargets((previous) => ({ ...previous, [student.id]: "" }));
      setNotes((previous) => ({ ...previous, [student.id]: "" }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update this admission.");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-lg font-bold text-slate-900">Admission Management</h1>
        <p className="mt-1 text-xs text-slate-500">Review course and payment details, record the decision, and confirm eligible admissions.</p>
      </header>
      {error && <p role="alert" className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"><AlertCircle className="h-4 w-4" />{error}</p>}
      {message && <p role="status" className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-xs text-teal-700">{message}</p>}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <p className="flex items-center justify-center gap-2 p-10 text-xs text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Loading admissions...</p>
        ) : students.length === 0 ? (
          <p className="p-10 text-center text-xs text-slate-500">No student admission records yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {students.map((student) => {
              const choices = ADMISSION_TRANSITIONS[student.admission_status] ?? [];
              return (
                <article key={student.id} className="grid gap-3 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(300px,1fr)]">
                  <div className="text-xs">
                    <h2 className="font-semibold text-slate-900">{student.full_name} · {student.admission_number}</h2>
                    <p className="mt-1 text-slate-600">{student.email || "No email"} · {student.phone}</p>
                    <p className="mt-1 text-slate-600">
                      {student.course_name || "Course not assigned"}
                      {student.batch_name ? ` · ${student.batch_name}` : ""}
                      {student.section ? ` · ${student.section}` : ""}
                    </p>
                    <p className="mt-1 capitalize text-slate-500">Admission: {student.admission_status.replaceAll("_", " ")}</p>
                    {student.admission_status === "admitted" && <p className="mt-1 font-semibold text-emerald-700">Student portal access approved</p>}
                  </div>
                  {choices.length > 0 && (
                    <div className="space-y-2">
                      <label htmlFor={`admission-status-${student.id}`} className="sr-only">Next admission status</label>
                      <select
                        id={`admission-status-${student.id}`}
                        value={targets[student.id] ?? ""}
                        onChange={(event) => setTargets((previous) => ({ ...previous, [student.id]: event.target.value }))}
                        className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs"
                      >
                        <option value="">Choose next status</option>
                        {choices.map((choice) => <option key={choice} value={choice}>{choice.replaceAll("_", " ")}</option>)}
                      </select>
                      <textarea
                        value={notes[student.id] ?? ""}
                        onChange={(event) => setNotes((previous) => ({ ...previous, [student.id]: event.target.value }))}
                        placeholder="Record review / decision notes"
                        className="min-h-16 w-full rounded-lg border border-slate-200 p-2 text-xs"
                      />
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={!targets[student.id] || savingId === student.id}
                          onClick={() => updateAdmission(student)}
                          className="h-8 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {savingId === student.id ? "Saving..." : "Save decision"}
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
