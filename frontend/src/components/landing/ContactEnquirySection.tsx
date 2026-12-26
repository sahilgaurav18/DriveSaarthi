"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Send } from "lucide-react";
import { api, ApiError } from "@/lib/api-client";
import { COURSE_SUMMARY } from "./data";

interface PublicSchoolOption {
  id: string;
  name: string;
  slug: string;
  city: string | null;
}

interface PublicEnquiryResponse {
  id: string;
  school_id: string;
  school_name: string;
  reference: string;
  message: string;
}

const inputCls =
  "mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#101D32] outline-none transition-colors focus:border-[#176B87] focus:ring-2 focus:ring-[#176B87]/15";

export function ContactEnquirySection() {
  const [schools, setSchools] = useState<PublicSchoolOption[]>([]);
  const [schoolId, setSchoolId] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [course, setCourse] = useState<string>(COURSE_SUMMARY[1].name);
  const [notes, setNotes] = useState("");
  const [website, setWebsite] = useState(""); // Honeypot spam trap
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedRef, setSubmittedRef] = useState<{ ref: string; schoolName: string } | null>(null);

  useEffect(() => {
    void api
      .get<PublicSchoolOption[]>("/public/schools", { skipAuth: true, skipSchoolHeader: true })
      .then((list) => {
        if (Array.isArray(list) && list.length > 0) {
          setSchools(list);
          setSchoolId(list[0].id);
        }
      })
      .catch(() => {
        // Keep form usable; backend picks default active school if reachable on submit.
      });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim() || name.trim().length < 2) {
      return setError("Please enter your full name.");
    }
    const digits = phone.replace(/\D/g, "");
    if (!/^\d{10,15}$/.test(digits)) {
      return setError("Please enter a valid 10-digit mobile number.");
    }

    setSubmitting(true);
    try {
      const res = await api.post<PublicEnquiryResponse>(
        "/public/enquiries",
        {
          school_id: schoolId || undefined,
          full_name: name.trim(),
          phone: digits,
          email: email.trim() || undefined,
          course_name: course,
          notes: notes.trim() || undefined,
          website: website || undefined,
        },
        { skipAuth: true, skipSchoolHeader: true }
      );

      setSubmittedRef({ ref: res.reference, schoolName: res.school_name });
      setName("");
      setPhone("");
      setEmail("");
      setNotes("");
      setWebsite("");
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.detail);
      } else {
        setError("Could not submit enquiry right now. Please try again.");
      }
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
            Submit an enquiry below and it goes straight to the selected driving
            school&apos;s Owner and Staff Enquiries dashboard for prompt follow-up.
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
                  Enquiry submitted ({submittedRef.ref})
                </h3>
                <p className="mt-1.5 text-sm text-slate-600">
                  Your enquiry has been sent to <strong>{submittedRef.schoolName}</strong>.
                  Their team will reach out to you shortly.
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

                {/* Honeypot anti-spam field */}
                <input
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  className="hidden"
                  aria-hidden="true"
                />

                {schools.length > 1 && (
                  <div>
                    <label htmlFor="enq-school" className="text-xs font-semibold text-[#101D32]">
                      Driving School *
                    </label>
                    <select
                      id="enq-school"
                      value={schoolId}
                      onChange={(e) => setSchoolId(e.target.value)}
                      className={inputCls}
                    >
                      {schools.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}{s.city ? ` (${s.city})` : ""}
                        </option>
                      ))}
                    </select>
                  </div>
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
                  <span>{submitting ? "Submitting..." : "Submit Enquiry"}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
