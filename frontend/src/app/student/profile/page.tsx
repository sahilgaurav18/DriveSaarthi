"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, FileText, Lock, ShieldCheck } from "lucide-react";
import {
  getUserInitials,
  updateCurrentUserProfile,
} from "@/services/auth.service";
import { studentService } from "@/services/student.service";
import { useStudentData } from "@/components/student/StudentDataProvider";
import {
  EnrollmentStatusBadge,
  StudentCard,
  StudentLoadingSkeleton,
  StudentPageHeader,
  formatINR,
  formatShortDate,
} from "@/components/student/StudentUi";

export default function StudentProfilePage() {
  const { user, overview, hasActiveMembership, loading, refresh } = useStudentData();

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [gender, setGender] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [emergencyName, setEmergencyName] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [pincode, setPincode] = useState("");

  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (overview?.student) {
      const s = overview.student;
      setFullName(s.full_name || "");
      setPhone(s.phone || "");
      setDateOfBirth(s.date_of_birth || "");
      setGender(s.gender || "");
      setBloodGroup(s.blood_group || "");
      setGuardianName(s.guardian_name || "");
      setEmergencyName(s.emergency_contact_name || "");
      setEmergencyPhone(s.emergency_contact_phone || "");
      setAddress(s.address || "");
      setCity(s.city || "");
      setStateName(s.state || "");
      setPincode(s.pincode || "");
    } else if (user) {
      setFullName(user.fullName || "");
      setPhone(user.phone || "");
    }
  }, [overview?.student, user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMessage(null);
    try {
      if (hasActiveMembership && overview) {
        await studentService.updateMe({
          full_name: fullName.trim(),
          phone: phone.trim(),
          date_of_birth: dateOfBirth || null,
          gender: gender || null,
          blood_group: bloodGroup || null,
          guardian_name: guardianName.trim() || null,
          emergency_contact_name: emergencyName.trim() || null,
          emergency_contact_phone: emergencyPhone.trim() || null,
          address: address.trim() || null,
          city: city.trim() || null,
          state: stateName.trim() || null,
          pincode: pincode.trim() || null,
        });
      } else {
        await updateCurrentUserProfile({
          full_name: fullName.trim(),
          phone: phone.trim() || undefined,
        });
      }
      await refresh();
      setSaveMessage({
        type: "success",
        text: "Profile updated and synced with your driving school records.",
      });
    } catch (err) {
      setSaveMessage({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Could not save profile changes. Please verify your inputs.",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading && !overview && !user) return <StudentLoadingSkeleton />;

  const student = overview?.student;

  return (
    <div className="space-y-6">
      <StudentPageHeader
        eyebrow="Personal Details"
        title="My Profile"
        description="Manage your permitted personal information. Sensitive admission, fee, and academic records remain protected by your driving school."
        actions={
          hasActiveMembership ? (
            <Link
              href="/student/documents"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#101D32] hover:bg-slate-50"
            >
              <FileText className="h-3.5 w-3.5 text-[#2563EB]" />
              My Documents
            </Link>
          ) : null
        }
      />

      {saveMessage ? (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
            saveMessage.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {saveMessage.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{saveMessage.text}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Read-only Canonical Identity Card */}
        <StudentCard className="h-fit space-y-5 p-6">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-[#101D32] to-[#176B87] text-2xl font-bold text-white shadow-sm">
              {getUserInitials(student?.full_name || user?.fullName || "", user?.email || "")}
            </div>
            <h2 className="mt-3 text-lg font-bold text-[#101D32]">
              {student?.full_name || user?.fullName || "Student"}
            </h2>
            <p className="text-xs text-slate-500">{student?.email || user?.email}</p>
            {student ? (
              <span className="mt-2 rounded-full bg-[#EFF6FF] px-3 py-1 font-mono text-xs font-semibold text-[#2563EB]">
                ID: {student.admission_number}
              </span>
            ) : null}
          </div>

          <div className="space-y-2.5 border-t border-slate-100 pt-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 text-slate-500">
                <Lock className="h-3 w-3" /> Admission Status
              </span>
              <span className="font-semibold capitalize text-[#101D32]">
                {student?.admission_status?.replace(/_/g, " ") || "Pending"}
              </span>
            </div>
            {student?.admission_date ? (
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Admission Date</span>
                <span className="font-semibold text-[#101D32]">
                  {formatShortDate(student.admission_date)}
                </span>
              </div>
            ) : null}
            {student?.batch_name ? (
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Batch</span>
                <span className="font-semibold text-[#101D32]">{student.batch_name}</span>
              </div>
            ) : null}
            {student?.section ? (
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Section</span>
                <span className="font-semibold text-[#101D32]">{student.section}</span>
              </div>
            ) : null}
            {overview ? (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Total Paid</span>
                  <span className="font-semibold tabular-nums text-emerald-700">
                    {formatINR(overview.payment_summary.total_paid)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Balance Due</span>
                  <span className="font-semibold tabular-nums text-amber-700">
                    {formatINR(overview.payment_summary.outstanding_balance)}
                  </span>
                </div>
              </>
            ) : null}
          </div>

          {overview && overview.enrollments.length > 0 ? (
            <div className="space-y-2 border-t border-slate-100 pt-4">
              <p className="text-xs font-semibold text-slate-500">Enrolled Courses</p>
              {overview.enrollments.map((enr) => (
                <div
                  key={enr.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs"
                >
                  <span className="truncate font-medium text-[#101D32]">{enr.course.name}</span>
                  <EnrollmentStatusBadge status={enr.display_status} />
                </div>
              ))}
            </div>
          ) : null}

          <div className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-[11px] text-slate-500">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
            <span>
              Student ID, admission status, fee totals, and enrollments are managed by authorized
              school staff.
            </span>
          </div>
        </StudentCard>

        {/* Editable Personal Information Form */}
        <StudentCard className="p-6 lg:col-span-2">
          <h2 className="font-[family-name:var(--font-heading)] text-base font-bold text-[#101D32]">
            Personal &amp; Contact Information
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Updates sync immediately across Student, Staff, and Owner portals.
          </p>

          <form onSubmit={(e) => void handleSave(e)} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold text-slate-600">Full Name</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-[#101D32] focus:border-[#3978E8] focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Email (verified)</label>
                <input
                  disabled
                  value={student?.email || user?.email || ""}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Phone Number</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-[#101D32] focus:border-[#3978E8] focus:outline-none"
                />
              </div>
              {hasActiveMembership ? (
                <>
                  <div>
                    <label className="text-xs font-semibold text-slate-600">Date of Birth</label>
                    <input
                      type="date"
                      value={dateOfBirth}
                      onChange={(e) => setDateOfBirth(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-[#101D32] focus:border-[#3978E8] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600">Gender</label>
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#101D32] focus:border-[#3978E8] focus:outline-none"
                    >
                      <option value="">Prefer not to specify</option>
                      <option value="female">Female</option>
                      <option value="male">Male</option>
                      <option value="non_binary">Non-binary</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600">Blood Group</label>
                    <input
                      value={bloodGroup}
                      onChange={(e) => setBloodGroup(e.target.value)}
                      placeholder="e.g., O+, A+, B+"
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-[#101D32] focus:border-[#3978E8] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600">Guardian Name</label>
                    <input
                      value={guardianName}
                      onChange={(e) => setGuardianName(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-[#101D32] focus:border-[#3978E8] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600">Emergency Contact Name</label>
                    <input
                      value={emergencyName}
                      onChange={(e) => setEmergencyName(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-[#101D32] focus:border-[#3978E8] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600">Emergency Contact Phone</label>
                    <input
                      value={emergencyPhone}
                      onChange={(e) => setEmergencyPhone(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-[#101D32] focus:border-[#3978E8] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-xs font-semibold text-slate-600">Street Address</label>
                    <textarea
                      rows={2}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-[#101D32] focus:border-[#3978E8] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600">City</label>
                    <input
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-[#101D32] focus:border-[#3978E8] focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-slate-600">State</label>
                      <input
                        value={stateName}
                        onChange={(e) => setStateName(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-[#101D32] focus:border-[#3978E8] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-600">PIN Code</label>
                      <input
                        value={pincode}
                        onChange={(e) => setPincode(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-[#101D32] focus:border-[#3978E8] focus:outline-none"
                      />
                    </div>
                  </div>
                </>
              ) : null}
            </div>

            <div className="flex justify-end border-t border-slate-100 pt-4">
              <button
                type="submit"
                disabled={saving}
                className="cursor-pointer rounded-xl bg-[#101D32] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#163B5E] disabled:opacity-60"
              >
                {saving ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </form>
        </StudentCard>
      </div>
    </div>
  );
}
