"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, HelpCircle, MessageSquare, Send } from "lucide-react";
import { enquiryService, EnquiryReadApi } from "@/services/enquiry.service";
import { useStudentData } from "@/components/student/StudentDataProvider";
import {
  EmptyStateCard,
  PaymentStatusBadge,
  StudentCard,
  StudentPageHeader,
  formatDateTime,
} from "@/components/student/StudentUi";

interface PublicSchoolOption {
  id: string;
  name: string;
  slug: string;
  city: string | null;
}

const TOPIC_PRESETS = [
  "Course Fees & Discounts",
  "Class Schedule & Timings",
  "Instructor Assignment",
  "Payment Verification",
  "General Assistance",
  "Complaint / Feedback",
];

export default function StudentSupportPage() {
  const { overview } = useStudentData();
  const [schools, setSchools] = useState<PublicSchoolOption[]>([]);
  const [schoolId, setSchoolId] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [history, setHistory] = useState<EnquiryReadApi[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");

  async function loadHistory() {
    setHistory(await enquiryService.listSupport());
  }

  useEffect(() => {
    let active = true;
    Promise.all([enquiryService.listPublicSchools(), enquiryService.listSupport()])
      .then(([availableSchools, enquiries]) => {
        if (!active) return;
        setSchools(availableSchools);
        setSchoolId(
          (previous) =>
            previous || overview?.school.id || availableSchools[0]?.id || ""
        );
        setHistory(enquiries);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Unable to load enquiries.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [overview?.school.id]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setResult("");
    setSaving(true);
    try {
      await enquiryService.submitSupport({
        school_id: schoolId,
        subject: subject.trim(),
        message: message.trim(),
      });
      setResult(
        "Your request has been logged. Routine course/fee questions receive instant verified answers; complex requests route automatically to Staff or Owner."
      );
      setSubject("");
      setMessage("");
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to submit the enquiry.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <StudentPageHeader
        eyebrow="Helpdesk & Enquiries"
        title="Support & Help"
        description="Ask about course fees, class schedules, payment verification, instructor assistance, or raise a complaint. Every conversation stays tied to your account."
      />

      {error ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}
      {result ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{result}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <StudentCard className="p-6 lg:col-span-2">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-4 w-4 text-[#2563EB]" />
            <h2 className="text-base font-bold text-[#101D32]">Raise a Request</h2>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {TOPIC_PRESETS.map((topic) => (
              <button
                key={topic}
                type="button"
                onClick={() => setSubject(topic)}
                className="cursor-pointer rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:border-[#3978E8] hover:bg-blue-50 hover:text-[#2563EB]"
              >
                {topic}
              </button>
            ))}
          </div>

          <form onSubmit={(e) => void submit(e)} className="mt-4 space-y-3.5">
            <div>
              <label htmlFor="enquiry-school" className="text-xs font-semibold text-slate-700">
                Driving School
              </label>
              <select
                id="enquiry-school"
                required
                value={schoolId}
                onChange={(event) => setSchoolId(event.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#101D32]"
              >
                <option value="">Select a school</option>
                {schools.map((school) => (
                  <option key={school.id} value={school.id}>
                    {school.name}
                    {school.city ? ` · ${school.city}` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="enquiry-subject" className="text-xs font-semibold text-slate-700">
                Subject
              </label>
              <input
                id="enquiry-subject"
                required
                minLength={2}
                maxLength={200}
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                placeholder="Brief topic of your enquiry"
                className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm text-[#101D32] focus:border-[#3978E8] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="enquiry-message" className="text-xs font-semibold text-slate-700">
                How can we help?
              </label>
              <textarea
                id="enquiry-message"
                required
                minLength={1}
                maxLength={2000}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Describe your question, payment reference, or schedule request…"
                className="mt-1 min-h-28 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-[#101D32] focus:border-[#3978E8] focus:outline-none"
              />
            </div>
            <button
              disabled={saving || !schoolId}
              type="submit"
              className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#101D32] px-4 text-sm font-semibold text-white hover:bg-[#163B5E] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              {saving ? "Submitting…" : "Submit Request"}
            </button>
          </form>
        </StudentCard>

        <StudentCard className="p-6 lg:col-span-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-[#0F766E]" />
              <h2 className="text-base font-bold text-[#101D32]">
                Conversation History ({history.length})
              </h2>
            </div>
          </div>

          <div className="mt-4">
            {loading ? (
              <div className="space-y-3">
                {[0, 1].map((i) => (
                  <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-100" />
                ))}
              </div>
            ) : history.length === 0 ? (
              <EmptyStateCard
                icon={MessageSquare}
                title="No support requests yet"
                description="Submit a question using the form on the left and track responses here."
              />
            ) : (
              <div className="space-y-4">
                {history.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/50 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#101D32]">
                        {item.subject || item.source}
                      </h3>
                      <PaymentStatusBadge status={item.status} />
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {item.created_at ? formatDateTime(item.created_at) : ""}
                    </p>
                    <ol className="mt-3 space-y-2">
                      {item.follow_up_notes
                        .filter((note) => !note.is_internal)
                        .map((note) => (
                          <li
                            key={note.id}
                            className="rounded-lg border border-slate-100 bg-white p-3 text-xs leading-relaxed text-slate-700"
                          >
                            {note.note}
                          </li>
                        ))}
                    </ol>
                    {item.owner_approval_status === "pending" ? (
                      <p className="mt-2.5 rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
                        Your request is awaiting a school owner decision.
                      </p>
                    ) : null}
                  </article>
                ))}
              </div>
            )}
          </div>
        </StudentCard>
      </div>
    </div>
  );
}
