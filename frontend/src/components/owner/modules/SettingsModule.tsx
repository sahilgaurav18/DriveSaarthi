"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { RotateCcw, Save, ShieldCheck, Upload } from "lucide-react";
import {
  AUTH_SESSION_UPDATED_EVENT,
  AuthServiceError,
  changePassword,
  fetchCurrentUser,
  getStoredSession,
  updateCurrentUserProfile,
} from "@/services/auth.service";
import { WEEK_DAYS } from "@/services/owner-mock.service";
import { ConfirmDialog } from "../ConfirmDialog";
import { useOwnerStore } from "../OwnerStoreProvider";

const inputCls =
  "mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

export function SettingsModule() {
  const {
    dataSource,
    settings,
    courses,
    updateSettings,
    resetSettings,
    resetAllDemoData,
    pushToast,
  } = useOwnerStore();

  const [tab, setTab] = useState<"school" | "rules" | "notifications" | "account">("school");
  const [draft, setDraft] = useState(settings);
  const [confirmResetAll, setConfirmResetAll] = useState(false);

  // Authenticated personal user profile state (kept separate from school settings)
  const [profileForm, setProfileForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    avatarUrl: "",
  });
  const [profileSaving, setProfileSaving] = useState(false);
  const [pwForm, setPwForm] = useState({ current: "", next: "", confirm: "" });
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSaving, setPwSaving] = useState(false);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  useEffect(() => {
    const syncProfile = () => {
      const session = getStoredSession();
      if (!session) return;
      setProfileForm({
        fullName: session.fullName || "",
        email: session.email || "",
        phone: session.phone || "",
        avatarUrl: session.avatarUrl || "",
      });
    };
    syncProfile();
    if (dataSource === "api") {
      void fetchCurrentUser().then((fresh) => {
        if (!fresh) return;
        setProfileForm({
          fullName: fresh.fullName || "",
          email: fresh.email || "",
          phone: fresh.phone || "",
          avatarUrl: fresh.avatarUrl || "",
        });
      }).catch(() => {});
    }
    window.addEventListener(AUTH_SESSION_UPDATED_EVENT, syncProfile);
    return () => window.removeEventListener(AUTH_SESSION_UPDATED_EVENT, syncProfile);
  }, [dataSource]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const requestedTab = new URLSearchParams(window.location.search).get("tab");
    if (
      requestedTab === "school" ||
      requestedTab === "rules" ||
      requestedTab === "notifications" ||
      requestedTab === "account"
    ) {
      setTab(requestedTab);
    }
  }, []);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_000_000) {
      pushToast("error", "Logo too large", "Choose an image smaller than 1 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setDraft((prev) => ({ ...prev, logoDataUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const toggleDay = (day: string) => {
    setDraft((prev) => ({
      ...prev,
      workingDays: prev.workingDays.includes(day)
        ? prev.workingDays.filter((d) => d !== day)
        : [...prev.workingDays, day],
    }));
  };

  const handleProfileUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileForm.fullName.trim()) {
      pushToast("error", "Name required", "Full name cannot be empty.");
      return;
    }
    if (dataSource === "api") {
      setProfileSaving(true);
      try {
        await updateCurrentUserProfile({
          full_name: profileForm.fullName.trim(),
          phone: profileForm.phone.trim() || undefined,
          avatar_url: profileForm.avatarUrl.trim() || null,
        });
        updateSettings({ ownerName: profileForm.fullName.trim() });
        pushToast("success", "Profile updated", "Saved to your account.");
      } catch (err) {
        pushToast(
          "error",
          "Profile update failed",
          err instanceof AuthServiceError ? err.message : "Could not update profile."
        );
      } finally {
        setProfileSaving(false);
      }
      return;
    }
    updateSettings({ ownerName: profileForm.fullName.trim() });
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    if (!pwForm.current) return setPwError("Enter your current password.");
    if (pwForm.next.length < 8) return setPwError("New password must be at least 8 characters.");
    if (pwForm.next !== pwForm.confirm) return setPwError("New passwords do not match.");
    if (pwForm.next === pwForm.current) {
      return setPwError("New password must be different from your current password.");
    }

    if (dataSource !== "api") {
      setPwError("Sign in with a live backend account to change your password.");
      return;
    }

    setPwSaving(true);
    try {
      const res = await changePassword({
        currentPassword: pwForm.current,
        newPassword: pwForm.next,
      });
      setPwForm({ current: "", next: "", confirm: "" });
      pushToast("success", "Password updated", res.message);
    } catch (err) {
      setPwError(
        err instanceof AuthServiceError
          ? err.message
          : "Unable to change password right now."
      );
    } finally {
      setPwSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-slate-900">School Settings</h1>
          <p className="text-xs text-slate-500">
            {dataSource === "api"
              ? "Manage school profile, working hours, fee rules, alerts & account security (synced to database)"
              : "Configure profile, logo, working hours, fee rules, alerts & account security (local preview mode)"}
          </p>
        </div>
        {dataSource !== "api" && (
          <button
            type="button"
            onClick={() => setConfirmResetAll(true)}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 text-xs font-semibold text-rose-600 hover:bg-rose-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset All Demo Data
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: "school", label: "School Profile & Logo" },
          { id: "rules", label: "Working Hours & Fees" },
          { id: "notifications", label: "Notifications" },
          { id: "account", label: "Account & Password" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold ${
              tab === t.id
                ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="max-w-3xl rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        {tab === "school" && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              updateSettings({
                schoolName: draft.schoolName,
                gstNumber: draft.gstNumber,
                email: draft.email,
                phone: draft.phone,
                address: draft.address,
                city: draft.city,
                logoDataUrl: draft.logoDataUrl,
              });
            }}
          >
            <div className="flex flex-wrap items-center gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
              <div className="flex h-16 w-28 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                {draft.logoDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={draft.logoDataUrl} alt="School logo preview" className="h-full w-full object-contain p-1" />
                ) : (
                  <span className="text-[10px] text-slate-400">Default Logo</span>
                )}
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-800">Driving School Logo</p>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                    <Upload className="h-3.5 w-3.5" /> Upload Image
                    <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                  </label>
                  {draft.logoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, logoDataUrl: "" }))}
                      className="cursor-pointer text-xs font-medium text-rose-600 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div><label className="text-xs font-semibold text-slate-700">School Name</label><input className={inputCls} value={draft.schoolName} onChange={(e) => setDraft({ ...draft, schoolName: e.target.value })} /></div>
              <div><label className="text-xs font-semibold text-slate-700">GSTIN</label><input className={inputCls} value={draft.gstNumber} onChange={(e) => setDraft({ ...draft, gstNumber: e.target.value })} /></div>
              <div><label className="text-xs font-semibold text-slate-700">Contact Email</label><input type="email" className={inputCls} value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} /></div>
              <div><label className="text-xs font-semibold text-slate-700">Phone Number</label><input className={inputCls} value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} /></div>
              <div className="sm:col-span-2"><label className="text-xs font-semibold text-slate-700">Address</label><input className={inputCls} value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} /></div>
              <div><label className="text-xs font-semibold text-slate-700">City &amp; State</label><input className={inputCls} value={draft.city} onChange={(e) => setDraft({ ...draft, city: e.target.value })} /></div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button type="button" onClick={resetSettings} className="h-9 cursor-pointer rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700">Reset</button>
              <button type="submit" className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-indigo-700"><Save className="h-3.5 w-3.5" /> Save Changes</button>
            </div>
          </form>
        )}

        {tab === "rules" && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              updateSettings({
                workingDays: draft.workingDays,
                openTime: draft.openTime,
                closeTime: draft.closeTime,
                gstRate: draft.gstRate,
                extraLessonFee: draft.extraLessonFee,
                lateCancelHours: draft.lateCancelHours,
                llMinTestDays: draft.llMinTestDays,
              });
            }}
          >
            <div>
              <label className="text-xs font-semibold text-slate-700">Working Days</label>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {WEEK_DAYS.map((day) => (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleDay(day)}
                    className={`cursor-pointer rounded-md border px-3 py-1.5 text-xs font-semibold ${
                      draft.workingDays.includes(day)
                        ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                        : "border-slate-200 bg-white text-slate-500"
                    }`}
                  >
                    {day}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div><label className="text-xs font-semibold text-slate-700">Opening Time</label><input type="time" className={inputCls} value={draft.openTime} onChange={(e) => setDraft({ ...draft, openTime: e.target.value })} /></div>
              <div><label className="text-xs font-semibold text-slate-700">Closing Time</label><input type="time" className={inputCls} value={draft.closeTime} onChange={(e) => setDraft({ ...draft, closeTime: e.target.value })} /></div>
              <div><label className="text-xs font-semibold text-slate-700">GST Rate (%)</label><input type="number" className={inputCls} value={draft.gstRate} onChange={(e) => setDraft({ ...draft, gstRate: Number(e.target.value) })} /></div>
              <div><label className="text-xs font-semibold text-slate-700">Extra Lesson Fee (₹)</label><input type="number" className={inputCls} value={draft.extraLessonFee} onChange={(e) => setDraft({ ...draft, extraLessonFee: Number(e.target.value) })} /></div>
              <div><label className="text-xs font-semibold text-slate-700">Late Cancel Window (hours)</label><input type="number" className={inputCls} value={draft.lateCancelHours} onChange={(e) => setDraft({ ...draft, lateCancelHours: Number(e.target.value) })} /></div>
              <div><label className="text-xs font-semibold text-slate-700">Min Days Before DL Test</label><input type="number" className={inputCls} value={draft.llMinTestDays} onChange={(e) => setDraft({ ...draft, llMinTestDays: Number(e.target.value) })} /></div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800">Active Courses ({courses.length})</span>
                <Link href="/owner/courses" className="font-semibold text-indigo-700 hover:underline">Manage Courses &amp; Fees</Link>
              </div>
              <p className="mt-1 text-slate-500">
                {courses.length === 0
                  ? "No courses created yet. Create a course before enrolling students."
                  : courses.map((c) => `${c.name} (₹${c.fee.toLocaleString("en-IN")})`).join(" • ")}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button type="button" onClick={resetSettings} className="h-9 cursor-pointer rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700">Reset</button>
              <button type="submit" className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-indigo-700"><Save className="h-3.5 w-3.5" /> Save Rules</button>
            </div>
          </form>
        )}

        {tab === "notifications" && (
          <div className="space-y-3">
            {[
              { key: "pendingFees" as const, title: "Pending Fee Alerts", desc: "Show unpaid student dues in header alerts & Smart Action Center." },
              { key: "lessonReminders" as const, title: "Upcoming Lesson Reminders", desc: "Highlight today's scheduled lessons automatically." },
              { key: "vehicleMaintenance" as const, title: "Fleet & Document Expiry Alerts", desc: "Warn when insurance/PUC is expiring soon or vehicle is in maintenance." },
              { key: "licenceExpiry" as const, title: "Licence Expiry Warnings", desc: "Remind 30 days before learner or driving licence expiry." },
              { key: "inquiryFollowup" as const, title: "Inquiry Follow-up Alerts", desc: "Surface pending leads requiring a call back." },
            ].map((item) => (
              <label
                key={item.key}
                className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border border-slate-200 p-3.5 hover:bg-slate-50"
              >
                <div>
                  <p className="text-xs font-semibold text-slate-900">{item.title}</p>
                  <p className="text-[11px] text-slate-500">{item.desc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={draft.notifications[item.key]}
                  onChange={(e) => {
                    const next = { ...draft.notifications, [item.key]: e.target.checked };
                    setDraft({ ...draft, notifications: next });
                    updateSettings({ notifications: next });
                  }}
                  className="h-4 w-4 cursor-pointer accent-indigo-600"
                />
              </label>
            ))}
          </div>
        )}

        {tab === "account" && (
          <div className="space-y-6">
            <form className="space-y-3.5" onSubmit={handleProfileUpdate}>
              <h2 className="text-sm font-bold text-slate-900">My Profile</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Full Name</label>
                  <input
                    className={inputCls}
                    value={profileForm.fullName}
                    onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Email Address</label>
                  <input
                    type="email"
                    disabled
                    className={`${inputCls} disabled:bg-slate-50 disabled:text-slate-500`}
                    value={profileForm.email}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Phone Number</label>
                  <input
                    type="tel"
                    className={inputCls}
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                    placeholder="Optional"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Profile Image URL</label>
                  <input
                    type="url"
                    className={inputCls}
                    value={profileForm.avatarUrl}
                    onChange={(e) => setProfileForm({ ...profileForm, avatarUrl: e.target.value })}
                    placeholder="https://..."
                  />
                </div>
              </div>
              <button type="submit" disabled={profileSaving} className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
                <Save className="h-3.5 w-3.5" /> {profileSaving ? "Saving..." : "Update Profile"}
              </button>
            </form>

            <form className="space-y-3.5 border-t border-slate-200 pt-5" onSubmit={handlePasswordChange}>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-teal-600" />
                <h2 className="text-sm font-bold text-slate-900">Change Password</h2>
              </div>
              {pwError && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{pwError}</p>}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div><label className="text-xs font-semibold text-slate-700">Current Password</label><input type="password" className={inputCls} disabled={pwSaving} value={pwForm.current} onChange={(e) => setPwForm({ ...pwForm, current: e.target.value })} /></div>
                <div><label className="text-xs font-semibold text-slate-700">New Password</label><input type="password" className={inputCls} disabled={pwSaving} value={pwForm.next} onChange={(e) => setPwForm({ ...pwForm, next: e.target.value })} /></div>
                <div><label className="text-xs font-semibold text-slate-700">Confirm Password</label><input type="password" className={inputCls} disabled={pwSaving} value={pwForm.confirm} onChange={(e) => setPwForm({ ...pwForm, confirm: e.target.value })} /></div>
              </div>
              <button type="submit" disabled={pwSaving} className="h-8 cursor-pointer rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50">
                {pwSaving ? "Updating..." : "Change Password"}
              </button>
            </form>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmResetAll}
        title="Reset all demo data?"
        description="This clears localStorage changes across all 12 modules and restores the original sample data."
        confirmLabel="Reset Everything"
        onCancel={() => setConfirmResetAll(false)}
        onConfirm={() => {
          resetAllDemoData();
          setConfirmResetAll(false);
        }}
      />
    </div>
  );
}
