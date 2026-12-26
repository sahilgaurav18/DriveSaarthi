"use client";

import React, { useState } from "react";
import { AlertCircle, CheckCircle2, Send } from "lucide-react";
import { COURSE_SUMMARY } from "./data";

const inputCls =
  "mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#101D32] outline-none transition-colors focus:border-[#176B87] focus:ring-2 focus:ring-[#176B87]/15";

export function ContactEnquirySection() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [course, setCourse] = useState<string>(COURSE_SUMMARY[1].name);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError("Please enter your full name.");
    const digits = phone.replace(/\D/g, "");
    if (!/^\d{10}$/.test(digits)) {
      return setError("Please enter a valid 10-digit mobile number.");
    }

    setSubmitting(true);
    try {
      // Dynamic import keeps the initial landing page JS bundle minimal.
      const { getTodayISO, loadOwnerState, saveOwnerState } = await import(
        "@/services/owner-mock.service"
      );
      const state = loadOwnerState();
      const matchedCourse =
        state.courses.find((c) => c.name === course) ?? state.courses[0];
      const today = getTodayISO();
      const id = `INQ-${Date.now().toString(36).toUpperCase().slice(-5)}`;

      saveOwnerState({
        ...state,
        inquiries: [
          {
            id,
            name: name.trim(),
            phone: digits,
            email: email.trim(),
            courseId: matchedCourse?.id ?? "",
            courseInterest: matchedCourse?.name ?? course,
            source: "Website",
            followUpDate: today,
            notes: notes.trim() || "Online enquiry submitted from landing page.",
            status: "New",
            createdAt: today,
            history: [
              {
                id: `IH-${Date.now()}`,
                date: today,
                note: notes.trim() || "Submitted online enquiry from landing page.",
                status: "New",
              },
            ],
          },
          ...state.inquiries,
        ],
        activities: [
          {
            id: `ACT-${Date.now()}`,
            kind: "inquiry",
            title: "Website enquiry received",
            detail: `${name.trim()} • ${matchedCourse?.name ?? course}`,
            timestamp: "Just now",
          },
          ...state.activities.slice(0, 19),
        ],
      });

      setSubmittedRef(id);
      setName("");
      setPhone("");
      setEmail("");
      setNotes("");
    } catch {
      setError("Could not save enquiry locally. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="contact" className="scroll-mt-20 bg-white py-20 sm:py-24">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="lg:col-span-5">
          <p className="font-heading text-xs font-bold uppercase tracking-[0.14em] text-[#176B87]">
            Contact &amp; Enquiry
          </p>
          <h2 className="section-display-title mt-3 font-extrabold text-[#101D32]">
            Send an{" "}
            <span className="font-serif-accent font-normal italic text-[#176B87]">
              enquiry
            </span>
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            Submit a demo enquiry below. In this frontend preview, submissions
            are saved to browser storage so you can view and convert them inside
            the Owner and Staff Enquiries dashboards.
          </p>
          <p className="mt-5 rounded-lg border border-slate-200 bg-[#F5F7FA] p-4 text-xs leading-relaxed text-slate-600">
            Update this section with your driving school&apos;s official phone
            number, email address, street address, and daily hours before
            production deployment.
          </p>
        </div>

        <div className="lg:col-span-7">
          <div className="rounded-xl border border-slate-200 bg-[#F5F7FA]/60 p-6 sm:p-8">
            {submittedRef ? (
              <div className="py-6 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-[#176B87]" />
                <h3 className="mt-3 font-heading text-lg font-bold text-[#101D32]">
                  Enquiry recorded ({submittedRef})
                </h3>
                <p className="mt-1.5 text-sm text-slate-600">
                  Saved in local demo storage. Sign in as Owner or Staff to
                  manage it under <strong>Enquiries</strong>.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmittedRef(null)}
                  className="mt-5 h-10 cursor-pointer rounded-lg bg-[#101D32] px-5 text-sm font-semibold text-white hover:bg-[#176B87]"
                >
                  Submit Another Enquiry
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                {error && (
                  <p className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {error}
                  </p>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="enq-name" className="text-xs font-semibold text-[#101D32]">
                      Full Name *
                    </label>
                    <input
                      id="enq-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Full name"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label htmlFor="enq-phone" className="text-xs font-semibold text-[#101D32]">
                      Mobile Number *
                    </label>
                    <input
                      id="enq-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="10-digit mobile"
                      className={inputCls}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="enq-email" className="text-xs font-semibold text-[#101D32]">
                      Email (Optional)
                    </label>
                    <input
                      id="enq-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label htmlFor="enq-course" className="text-xs font-semibold text-[#101D32]">
                      Course Interest
                    </label>
                    <select
                      id="enq-course"
                      value={course}
                      onChange={(e) => setCourse(e.target.value)}
                      className={inputCls}
                    >
                      {COURSE_SUMMARY.map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name} ({c.fee})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="enq-notes" className="text-xs font-semibold text-[#101D32]">
                    Preferred Time / Notes
                  </label>
                  <textarea
                    id="enq-notes"
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Preferred slot or pick-up area..."
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#101D32] outline-none transition-colors focus:border-[#176B87] focus:ring-2 focus:ring-[#176B87]/15"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#101D32] px-6 text-sm font-bold text-white transition-colors hover:bg-[#176B87] disabled:opacity-60"
                >
                  <Send className="h-4 w-4 text-[#F2A541]" />
                  <span>{submitting ? "Saving..." : "Submit Enquiry"}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
