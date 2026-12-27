"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, KeyRound, LogOut, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api-client";
import { logoutUser } from "@/services/auth.service";
import { ConfirmDialog } from "@/components/owner/ConfirmDialog";
import { useStudentData } from "@/components/student/StudentDataProvider";
import { StudentCard, StudentPageHeader } from "@/components/student/StudentUi";

export default function StudentSettingsPage() {
  const router = useRouter();
  const { user, overview } = useStudentData();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [confirmLogout, setConfirmLogout] = useState(false);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (newPassword.length < 8) {
      setFeedback({ type: "error", text: "New password must be at least 8 characters." });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({ type: "error", text: "New password and confirmation do not match." });
      return;
    }
    setSaving(true);
    try {
      await api.post("/auth/change-password", {
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setFeedback({ type: "success", text: "Password updated successfully." });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Could not update password.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    setConfirmLogout(false);
    await logoutUser();
    router.push("/student/login");
  };

  return (
    <div className="space-y-6">
      <StudentPageHeader
        eyebrow="Account & Security"
        title="Settings"
        description="Manage your account password, review session status, or sign out of DriveSaarthi."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Change Password */}
        <StudentCard className="p-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB]">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#101D32]">Change Password</h2>
              <p className="text-xs text-slate-500">Use a strong password of at least 8 characters.</p>
            </div>
          </div>

          {feedback ? (
            <div
              className={`mt-4 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                feedback.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-rose-200 bg-rose-50 text-rose-700"
              }`}
            >
              {feedback.type === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          ) : null}

          <form onSubmit={(e) => void handlePasswordChange(e)} className="mt-4 space-y-3.5">
            <div>
              <label className="text-xs font-semibold text-slate-600">Current Password</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-[#101D32] focus:border-[#3978E8] focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">New Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-[#101D32] focus:border-[#3978E8] focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Confirm New Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-[#101D32] focus:border-[#3978E8] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="cursor-pointer rounded-xl bg-[#101D32] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#163B5E] disabled:opacity-60"
            >
              {saving ? "Updating…" : "Update Password"}
            </button>
          </form>
        </StudentCard>

        {/* Session & Sign Out */}
        <div className="space-y-5">
          <StudentCard className="p-6">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#101D32]">Account Overview</h2>
                <p className="text-xs text-slate-500">Current authenticated student session.</p>
              </div>
            </div>

            <div className="mt-4 space-y-2.5 text-xs">
              <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                <span className="text-slate-500">Email</span>
                <span className="font-semibold text-[#101D32]">{user?.email || "—"}</span>
              </div>
              <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                <span className="text-slate-500">Role</span>
                <span className="font-semibold capitalize text-[#101D32]">{user?.role || "student"}</span>
              </div>
              <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                <span className="text-slate-500">Student ID</span>
                <span className="font-mono font-semibold text-[#101D32]">
                  {overview?.student.admission_number || "Pending Admission"}
                </span>
              </div>
              <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                <span className="text-slate-500">Linked Driving School</span>
                <span className="font-semibold text-[#101D32]">
                  {overview?.school.name || user?.schoolName || "None yet"}
                </span>
              </div>
            </div>
          </StudentCard>

          <StudentCard className="border-rose-100 p-6">
            <h2 className="text-base font-bold text-[#101D32]">Sign Out</h2>
            <p className="mt-1 text-xs text-slate-500">
              End your active DriveSaarthi session on this device.
            </p>
            <button
              type="button"
              onClick={() => setConfirmLogout(true)}
              className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </button>
          </StudentCard>
        </div>
      </div>

      <ConfirmDialog
        open={confirmLogout}
        title="Sign out of DriveSaarthi?"
        description="You will be signed out of your Student Portal session on this browser."
        confirmLabel="Sign Out"
        onCancel={() => setConfirmLogout(false)}
        onConfirm={() => void handleLogout()}
      />
    </div>
  );
}
