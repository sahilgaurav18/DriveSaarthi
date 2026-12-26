"use client";

import React, { useState } from "react";
import { AlertCircle, Loader2, Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
import {
  AccountCreatedConfirmation,
  AccountCredentialsFields,
} from "@/components/shared/AccountCredentialsFields";
import { AccountStatusBadge } from "@/components/shared/AccountStatusBadge";
import { ApiError } from "@/lib/api-client";
import { formatDateShort, getTodayISO } from "@/services/owner-mock.service";
import { schoolService } from "@/services/school.service";
import { LoginAccountStatus, StaffPermission, StaffRecord } from "@/types/owner";
import { ConfirmDialog } from "../ConfirmDialog";
import { ModalShell } from "../ModalShell";
import { useOwnerStore } from "../OwnerStoreProvider";
import { StatusPill } from "../StatusPill";

const inputCls =
  "mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-[#176B87] focus:ring-2 focus:ring-[#176B87]/15";

const ALL_PERMS: Array<{ id: StaffPermission; label: string }> = [
  { id: "students", label: "Students" },
  { id: "inquiries", label: "Inquiries" },
  { id: "bookings", label: "Lesson Scheduling" },
  { id: "payments", label: "Payments & Receipts" },
  { id: "attendance", label: "Attendance" },
  { id: "licences", label: "Licences" },
];

export function StaffModule() {
  const {
    staff,
    dataSource,
    apiSyncing,
    refreshFromBackend,
    pushToast,
    addStaff,
    updateStaff,
    deleteStaff,
  } = useOwnerStore();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StaffRecord | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{
    name: string;
    loginIdentifier?: string;
    accountStatus: LoginAccountStatus;
    tempPassword?: string;
  } | null>(null);

  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    roleTitle: "Front Desk Executive",
    permissions: ["students", "inquiries", "bookings"] as StaffPermission[],
    status: "Active" as "Active" | "Inactive",
  });

  // In-memory-only credentials state (NEVER persisted to localStorage!)
  const [createLogin, setCreateLogin] = useState(false);
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [tempPassword, setTempPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const resetCredentialInputs = (emailHint = "") => {
    setCreateLogin(false);
    setLoginIdentifier(emailHint);
    setTempPassword("");
    setConfirmPassword("");
  };

  const openAdd = () => {
    setEditing(null);
    setError(null);
    setConfirmation(null);
    setForm({
      name: "",
      email: "",
      phone: "",
      roleTitle: "Front Desk Executive",
      permissions: ["students", "inquiries", "bookings"],
      status: "Active",
    });
    resetCredentialInputs("");
    setFormOpen(true);
  };

  const openEdit = (s: StaffRecord) => {
    setEditing(s);
    setError(null);
    setConfirmation(null);
    setForm({
      name: s.name,
      email: s.email,
      phone: s.phone,
      roleTitle: s.roleTitle,
      permissions: s.permissions,
      status: s.status,
    });
    resetCredentialInputs(s.loginIdentifier || s.email);
    setFormOpen(true);
  };

  const closeModal = () => {
    setFormOpen(false);
    setConfirmation(null);
    setTempPassword("");
    setConfirmPassword("");
  };

  const togglePerm = (p: StaffPermission) => {
    setForm((prev) => ({
      ...prev,
      permissions: prev.permissions.includes(p)
        ? prev.permissions.filter((x) => x !== p)
        : [...prev.permissions, p],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.name.trim()) return setError("Staff name is required.");
    const normEmail = (loginIdentifier || form.email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normEmail)) {
      return setError("Enter a valid email address.");
    }
    const digits = form.phone.replace(/\D/g, "");
    if (!/^\d{10}$/.test(digits) && !(editing && dataSource === "api" && !digits)) {
      return setError("Enter a valid 10-digit phone number.");
    }

    if (createLogin) {
      if (tempPassword.length < 8) {
        return setError("Temporary password must be at least 8 characters.");
      }
      if (tempPassword !== confirmPassword) {
        return setError("Temporary passwords do not match.");
      }
    }

    // Live FastAPI + Supabase PostgreSQL persistence
    if (dataSource === "api") {
      setSaving(true);
      try {
        if (editing) {
          const updated = await schoolService.updateMemberAccount(editing.id, {
            is_active: createLogin ? true : editing.status === "Active",
            temp_password: createLogin ? tempPassword : undefined,
          });
          await refreshFromBackend();
          pushToast("success", "Staff updated", `${updated.user_full_name ?? form.name} saved to database.`);
          setConfirmation({
            name: updated.user_full_name ?? form.name.trim(),
            loginIdentifier: updated.user_email ?? normEmail,
            accountStatus: updated.has_login_account
              ? updated.is_active ? "Active" : "Inactive"
              : "Not Created",
            tempPassword: createLogin ? tempPassword : undefined,
          });
        } else {
          const created = await schoolService.createStaff({
            full_name: form.name.trim(),
            email: form.email.trim().toLowerCase() || normEmail,
            phone: digits,
            create_login: createLogin,
            temp_password: createLogin ? tempPassword : undefined,
          });
          await refreshFromBackend();
          pushToast(
            "success",
            "Staff account saved",
            `${created.user_full_name ?? form.name} is saved permanently in the database.`
          );
          setConfirmation({
            name: created.user_full_name ?? form.name.trim(),
            loginIdentifier: created.user_email ?? normEmail,
            accountStatus: created.has_login_account
              ? created.is_active ? "Active" : "Inactive"
              : "Not Created",
            tempPassword: createLogin ? tempPassword : undefined,
          });
        }
        setTempPassword("");
        setConfirmPassword("");
      } catch (err) {
        const msg = err instanceof ApiError ? err.detail : "Failed to save staff account.";
        setError(msg);
        pushToast("error", "Save failed", msg);
      } finally {
        setSaving(false);
      }
      return;
    }

    // Local preview fallback (when unauthenticated without JWT)
    const nextAccountStatus: LoginAccountStatus = createLogin
      ? "Pending Activation"
      : editing?.accountStatus ?? "Not Created";
    const nextLoginId = createLogin ? normEmail : editing?.loginIdentifier;

    if (editing) {
      updateStaff(editing.id, {
        ...form,
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: digits,
        loginIdentifier: nextLoginId,
        accountStatus: nextAccountStatus,
      });
    } else {
      addStaff({
        ...form,
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: digits,
        joinedDate: getTodayISO(),
        loginIdentifier: nextLoginId,
        accountStatus: nextAccountStatus,
      });
    }

    setConfirmation({
      name: form.name.trim(),
      loginIdentifier: nextLoginId,
      accountStatus: nextAccountStatus,
      tempPassword: createLogin ? tempPassword : undefined,
    });
    setTempPassword("");
    setConfirmPassword("");
  };

  const handleToggleStatus = async (s: StaffRecord) => {
    const next = s.status === "Active" ? "Inactive" : "Active";
    if (dataSource === "api") {
      try {
        await schoolService.updateMemberAccount(s.id, { is_active: next === "Active" });
        await refreshFromBackend();
        pushToast("success", "Status updated", `${s.name} is now ${next}.`);
      } catch (err) {
        pushToast(
          "error",
          "Could not update status",
          err instanceof ApiError ? err.detail : "Update failed."
        );
      }
      return;
    }
    updateStaff(s.id, {
      status: next,
      accountStatus: next === "Inactive" ? "Inactive" : "Active",
    });
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    if (dataSource === "api") {
      try {
        await schoolService.removeMember(deleteId);
        await refreshFromBackend();
        pushToast("success", "Staff removed", "Member removed from your school.");
      } catch (err) {
        pushToast(
          "error",
          "Delete failed",
          err instanceof ApiError ? err.detail : "Could not remove staff member."
        );
      } finally {
        setDeleteId(null);
      }
      return;
    }
    deleteStaff(deleteId);
    setDeleteId(null);
  };

  const deleteTarget = staff.find((s) => s.id === deleteId);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-slate-900">Staff Management</h1>
          <p className="text-xs text-slate-500">
            Create staff profiles, manage permissions, and track login access status (Owner-only)
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#101D32] px-3.5 text-xs font-semibold text-white hover:bg-[#176B87]"
        >
          <Plus className="h-3.5 w-3.5" /> Add Staff
        </button>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50/60 px-4 py-2.5 text-xs text-indigo-900">
        <ShieldCheck className="h-4 w-4 shrink-0 text-indigo-600" />
        <span>
          Role is automatically locked to <strong>Staff</strong>.{" "}
          {dataSource === "api"
            ? "Connected to live database — staff accounts are saved permanently via Supabase Auth & PostgreSQL."
            : "Staff sign in via the common Login page once authenticated with the backend."}
        </span>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-3.5 py-2.5">Staff Member</th>
                <th className="px-3.5 py-2.5">Designation</th>
                <th className="px-3.5 py-2.5">Permissions</th>
                <th className="px-3.5 py-2.5">Login Access</th>
                <th className="px-3.5 py-2.5">Joined</th>
                <th className="px-3.5 py-2.5">Status</th>
                <th className="px-3.5 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {apiSyncing && staff.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3.5 py-10 text-center text-slate-500">
                    <Loader2 className="mx-auto mb-1.5 h-5 w-5 animate-spin text-indigo-600" />
                    Loading staff records from database...
                  </td>
                </tr>
              ) : staff.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3.5 py-10 text-center text-slate-500">
                    No staff members added yet. Click <strong>Add Staff</strong> to create one.
                  </td>
                </tr>
              ) : (
                staff.map((s) => {
                  const acctStatus: LoginAccountStatus =
                    s.accountStatus ?? (s.status === "Active" ? "Active" : "Inactive");
                  return (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="px-3.5 py-2.5">
                        <p className="font-semibold text-slate-900">{s.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {s.email}
                          {s.phone ? ` • ${s.phone}` : ""}
                        </p>
                      </td>
                      <td className="px-3.5 py-2.5 capitalize text-slate-700">{s.roleTitle}</td>
                      <td className="px-3.5 py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {s.permissions.map((p) => (
                            <span key={p} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium capitalize text-slate-700">
                              {p}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <AccountStatusBadge status={acctStatus} />
                        {s.loginIdentifier && (
                          <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                            {s.loginIdentifier}
                          </p>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-slate-600">{formatDateShort(s.joinedDate)}</td>
                      <td className="px-3.5 py-2.5">
                        <button
                          type="button"
                          onClick={() => void handleToggleStatus(s)}
                          className="cursor-pointer"
                          title="Toggle Active/Inactive"
                        >
                          <StatusPill label={s.status} />
                        </button>
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button type="button" onClick={() => openEdit(s)} className="cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-slate-100"><Pencil className="h-3.5 w-3.5" /></button>
                          <button type="button" onClick={() => setDeleteId(s.id)} className="cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <ModalShell
        open={formOpen}
        onClose={closeModal}
        title={confirmation ? "Account Confirmation" : editing ? "Edit Staff Member" : "Add Staff Account"}
        size="lg"
      >
        {confirmation ? (
          <AccountCreatedConfirmation
            roleLabel="Staff"
            name={confirmation.name}
            loginIdentifier={confirmation.loginIdentifier}
            accountStatus={confirmation.accountStatus}
            tempPassword={confirmation.tempPassword}
            onDone={closeModal}
          />
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
            {error && (
              <p className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0" /> {error}
              </p>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div><label className="text-xs font-semibold text-slate-700">Full Name *</label><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
              <div><label className="text-xs font-semibold text-slate-700">Designation</label><input className={inputCls} value={form.roleTitle} onChange={(e) => setForm({ ...form, roleTitle: e.target.value })} /></div>
              <div><label className="text-xs font-semibold text-slate-700">Email *</label><input type="email" className={inputCls} value={form.email} onChange={(e) => { setForm({ ...form, email: e.target.value }); if (!loginIdentifier) setLoginIdentifier(e.target.value); }} disabled={Boolean(editing && dataSource === "api")} /></div>
              <div><label className="text-xs font-semibold text-slate-700">Phone *</label><input className={inputCls} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Assigned Module Permissions</label>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {ALL_PERMS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePerm(p.id)}
                    className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium ${
                      form.permissions.includes(p.id)
                        ? "border-[#176B87]/40 bg-[#176B87]/10 text-[#176B87]"
                        : "border-slate-200 bg-white text-slate-500"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <AccountCredentialsFields
              roleLabel="Staff"
              createLogin={createLogin}
              onToggleCreateLogin={setCreateLogin}
              loginIdentifier={loginIdentifier}
              onChangeLoginIdentifier={setLoginIdentifier}
              tempPassword={tempPassword}
              onChangeTempPassword={setTempPassword}
              confirmPassword={confirmPassword}
              onChangeConfirmPassword={setConfirmPassword}
            />

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={closeModal} disabled={saving} className="h-9 cursor-pointer rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700">Cancel</button>
              <button type="submit" disabled={saving} className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#101D32] px-4 text-xs font-semibold text-white hover:bg-[#176B87] disabled:opacity-60">
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {saving ? "Saving..." : editing ? "Save Changes" : "Save Staff"}
              </button>
            </div>
          </form>
        )}
      </ModalShell>

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Delete staff account?"
        description={deleteTarget ? `Remove ${deleteTarget.name} from staff list?` : ""}
        confirmLabel="Delete"
        onCancel={() => setDeleteId(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
