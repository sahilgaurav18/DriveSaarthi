"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Eye,
  Loader2,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  UserCheck,
  UserX,
} from "lucide-react";
import {
  AccountCreatedConfirmation,
  AccountCredentialsFields,
} from "@/components/shared/AccountCredentialsFields";
import { AccountStatusBadge } from "@/components/shared/AccountStatusBadge";
import { ApiError } from "@/lib/api-client";
import { instructorService } from "@/services/instructor.service";
import {
  formatDateShort,
  formatShiftLabel,
  formatTime12h,
  WEEK_DAYS,
} from "@/services/owner-mock.service";
import { InstructorRecord, InstructorStatus, LoginAccountStatus } from "@/types/owner";
import { ConfirmDialog } from "../ConfirmDialog";
import { ModalShell } from "../ModalShell";
import { useOwnerStore } from "../OwnerStoreProvider";
import { StatusPill } from "../StatusPill";

const inputCls =
  "mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-[#176B87] focus:ring-2 focus:ring-[#176B87]/15";

export function InstructorsModule() {
  const {
    instructors,
    vehicles,
    students,
    lessons,
    globalSearch,
    dataSource,
    apiSyncing,
    refreshFromBackend,
    pushToast,
    addInstructor,
    updateInstructor,
    deleteInstructor,
  } = useOwnerStore();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | InstructorStatus>("All");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<InstructorRecord | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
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
    phone: "",
    email: "",
    shiftStart: "06:00",
    shiftEnd: "14:00",
    workingDays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as string[],
    specialty: "Car Learner",
    isWoman: false,
    experienceYears: "4",
    rating: "4.7",
    assignedVehicleId: "",
    status: "On Shift" as InstructorStatus,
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

  const filtered = useMemo(() => {
    const q = (search || globalSearch).trim().toLowerCase();
    return instructors.filter((ins) => {
      if (statusFilter !== "All" && ins.status !== statusFilter) return false;
      if (!q) return true;
      return `${ins.name} ${ins.phone} ${ins.specialty}`.toLowerCase().includes(q);
    });
  }, [instructors, search, globalSearch, statusFilter]);

  const openAdd = () => {
    setEditing(null);
    setError(null);
    setConfirmation(null);
    setForm({
      name: "",
      phone: "",
      email: "",
      shiftStart: "06:00",
      shiftEnd: "14:00",
      workingDays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
      specialty: "Car Learner",
      isWoman: false,
      experienceYears: "4",
      rating: "4.7",
      assignedVehicleId: "",
      status: "On Shift",
    });
    resetCredentialInputs("");
    setFormOpen(true);
  };

  const openEdit = (ins: InstructorRecord, enableLogin = false) => {
    setEditing(ins);
    setError(null);
    setConfirmation(null);
    setForm({
      name: ins.name,
      phone: ins.phone,
      email: ins.email,
      shiftStart: ins.shiftStart,
      shiftEnd: ins.shiftEnd,
      workingDays: ins.workingDays,
      specialty: ins.specialty,
      isWoman: ins.isWoman,
      experienceYears: String(ins.experienceYears),
      rating: String(ins.rating),
      assignedVehicleId: ins.assignedVehicleId,
      status: ins.status,
    });
    resetCredentialInputs(ins.loginIdentifier || ins.email);
    if (enableLogin) setCreateLogin(true);
    setFormOpen(true);
  };

  const closeModal = () => {
    setFormOpen(false);
    setConfirmation(null);
    setTempPassword("");
    setConfirmPassword("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.name.trim()) return setError("Instructor name is required.");
    const digits = form.phone.replace(/\D/g, "");
    if (!/^\d{10}$/.test(digits)) return setError("Enter a valid 10-digit phone number.");
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      return setError("Enter a valid email address.");
    }
    if (form.shiftStart >= form.shiftEnd) return setError("Shift end must be after shift start.");

    const loginEmail = (loginIdentifier || form.email).trim().toLowerCase();
    if (createLogin) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(loginEmail)) {
        return setError("Enter a valid login email address for this instructor.");
      }
      if (tempPassword.length < 8) {
        return setError("Temporary password must be at least 8 characters.");
      }
      if (tempPassword !== confirmPassword) return setError("Temporary passwords do not match.");
    }

    // Live FastAPI + Supabase PostgreSQL persistence
    if (dataSource === "api") {
      setSaving(true);
      const specs = form.specialty
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const isActive = form.status !== "Off Duty" && form.status !== "On Leave";
      try {
        if (editing) {
          const updated = await instructorService.update(editing.id, {
            full_name: form.name.trim(),
            phone: digits,
            email: form.email.trim().toLowerCase() || null,
            specializations: specs.length > 0 ? specs : ["Car Learner"],
            working_hours: {
              shift_start: form.shiftStart,
              shift_end: form.shiftEnd,
              days: form.workingDays,
            },
            is_active: isActive,
          });
          let finalRecord = updated;
          if (createLogin) {
            finalRecord = await instructorService.updateAccount(editing.id, {
              login_email: loginEmail,
              temp_password: tempPassword,
              is_active: true,
            });
          }
          await refreshFromBackend();
          pushToast("success", "Instructor updated", `${finalRecord.full_name} saved to database.`);
          setConfirmation({
            name: finalRecord.full_name,
            loginIdentifier: createLogin ? loginEmail : (finalRecord.email ?? undefined),
            accountStatus: finalRecord.has_login_account
              ? finalRecord.login_active ? "Active" : "Inactive"
              : "Not Created",
            tempPassword: createLogin ? tempPassword : undefined,
          });
        } else {
          const created = await instructorService.create({
            full_name: form.name.trim(),
            phone: digits,
            email: form.email.trim().toLowerCase() || (createLogin ? loginEmail : null),
            specializations: specs.length > 0 ? specs : ["Car Learner"],
            working_hours: {
              shift_start: form.shiftStart,
              shift_end: form.shiftEnd,
              days: form.workingDays,
            },
            is_active: isActive,
            create_login: createLogin,
            login_email: createLogin ? loginEmail : undefined,
            temp_password: createLogin ? tempPassword : undefined,
          });
          await refreshFromBackend();
          pushToast(
            "success",
            "Instructor saved",
            `${created.full_name} is saved permanently in the database.`
          );
          setConfirmation({
            name: created.full_name,
            loginIdentifier: createLogin ? loginEmail : (created.email ?? undefined),
            accountStatus: created.has_login_account
              ? created.login_active ? "Active" : "Inactive"
              : "Not Created",
            tempPassword: createLogin ? tempPassword : undefined,
          });
        }
        setTempPassword("");
        setConfirmPassword("");
      } catch (err) {
        const msg = err instanceof ApiError ? err.detail : "Failed to save instructor.";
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
    const nextLoginId = createLogin ? loginEmail : editing?.loginIdentifier;

    const payload = {
      name: form.name.trim(),
      phone: digits,
      email: form.email.trim().toLowerCase(),
      shiftStart: form.shiftStart,
      shiftEnd: form.shiftEnd,
      workingDays: form.workingDays,
      specialty: form.specialty.trim() || "Car Learner",
      isWoman: form.isWoman,
      experienceYears: Math.max(0, Number(form.experienceYears) || 0),
      rating: Math.min(5, Math.max(1, Number(form.rating) || 4.5)),
      assignedVehicleId: form.assignedVehicleId,
      status: form.status,
      loginIdentifier: nextLoginId,
      accountStatus: nextAccountStatus,
    };

    if (editing) updateInstructor(editing.id, payload);
    else addInstructor(payload);

    setConfirmation({
      name: payload.name,
      loginIdentifier: nextLoginId,
      accountStatus: nextAccountStatus,
      tempPassword: createLogin ? tempPassword : undefined,
    });
    setTempPassword("");
    setConfirmPassword("");
  };

  const handleToggleAccount = async (ins: InstructorRecord, nextActive: boolean) => {
    if (dataSource === "api") {
      try {
        await instructorService.updateAccount(ins.id, { is_active: nextActive });
        await refreshFromBackend();
        pushToast(
          "success",
          nextActive ? "Account activated" : "Account deactivated",
          `${ins.name}'s login access is now ${nextActive ? "Active" : "Inactive"}.`
        );
      } catch (err) {
        pushToast(
          "error",
          "Account update failed",
          err instanceof ApiError ? err.detail : "Could not update instructor access."
        );
      }
      return;
    }
    updateInstructor(ins.id, { accountStatus: nextActive ? "Active" : "Inactive" });
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    if (dataSource === "api") {
      try {
        await instructorService.remove(deleteId);
        await refreshFromBackend();
        pushToast("success", "Instructor deleted", "Record removed from database.");
      } catch (err) {
        pushToast(
          "error",
          "Delete failed",
          err instanceof ApiError ? err.detail : "Instructor may have bookings; deactivate instead."
        );
      } finally {
        setDeleteId(null);
      }
      return;
    }
    deleteInstructor(deleteId);
    setDeleteId(null);
  };

  const toggleDay = (day: string) => {
    setForm((prev) => ({
      ...prev,
      workingDays: prev.workingDays.includes(day)
        ? prev.workingDays.filter((d) => d !== day)
        : [...prev.workingDays, day],
    }));
  };

  const viewingIns = instructors.find((i) => i.id === viewingId) ?? null;
  const viewingStudents = viewingIns ? students.filter((s) => s.instructorId === viewingIns.id) : [];
  const viewingLessons = viewingIns ? lessons.filter((l) => l.instructorId === viewingIns.id) : [];
  const deleteTarget = instructors.find((i) => i.id === deleteId);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-slate-900">Instructor Management</h1>
          <p className="text-xs text-slate-500">
            Manage shifts, availability, vehicle assignments &amp; teaching performance
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          <Plus className="h-3.5 w-3.5" /> Add Instructor
        </button>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-[#176B87]/20 bg-[#176B87]/5 px-4 py-2.5 text-xs text-[#101D32]">
        <ShieldCheck className="h-4 w-4 shrink-0 text-[#176B87]" />
        <span>
          Role is automatically locked to <strong>Instructor</strong>.{" "}
          {dataSource === "api"
            ? "Connected to live database — instructors and login credentials save permanently via Supabase Auth & PostgreSQL."
            : "Instructors sign in via the common Login page once authenticated with the backend."}
        </span>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, specialty..."
              className="h-8.5 w-full rounded-lg border border-slate-200 bg-[#F6F7F9] pl-8 pr-3 text-xs outline-none focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="h-8.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700"
          >
            <option value="All">All Status</option>
            <option value="On Shift">On Shift</option>
            <option value="Available">Available</option>
            <option value="Off Duty">Off Duty</option>
            <option value="On Leave">On Leave</option>
          </select>
        </div>

        {apiSyncing && instructors.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">
            <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-[#176B87]" />
            Loading instructors from database...
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">
            No instructors found. Click <strong>Add Instructor</strong> to add one.
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((ins) => {
              const veh = vehicles.find((v) => v.id === ins.assignedVehicleId);
              const assignedStudentsCount = students.filter((s) => s.instructorId === ins.id).length;
              const insLessons = lessons.filter((l) => l.instructorId === ins.id);
              const completedCount = insLessons.filter((l) => l.status === "Completed").length;
              const acctStatus: LoginAccountStatus = ins.accountStatus ?? "Not Created";
              return (
                <div key={ins.id} className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-[#176B87]/40">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <h2 className="text-sm font-bold text-slate-900">{ins.name}</h2>
                        {ins.isWoman && (
                          <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-700">
                            Woman
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">{ins.specialty}</p>
                    </div>
                    <StatusPill label={ins.status} />
                  </div>

                  <dl className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs">
                    <div className="flex justify-between"><dt className="text-slate-500">Shift</dt><dd className="font-medium text-slate-800">{formatShiftLabel(ins.shiftStart, ins.shiftEnd)}</dd></div>
                    <div className="flex justify-between"><dt className="text-slate-500">Vehicle</dt><dd className="font-mono text-[11px] font-semibold text-slate-800">{veh?.reg ?? "Unassigned"}</dd></div>
                    <div className="flex justify-between"><dt className="text-slate-500">Students / Lessons</dt><dd className="font-semibold text-slate-800">{assignedStudentsCount} / {insLessons.length} ({completedCount} done)</dd></div>
                    <div className="flex justify-between"><dt className="text-slate-500">Rating</dt><dd className="inline-flex items-center gap-1 font-semibold text-amber-600"><Star className="h-3 w-3 fill-amber-400 text-amber-400" /> {ins.rating.toFixed(1)} • {ins.experienceYears}y</dd></div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <dt className="text-slate-500">Login Access</dt>
                      <dd className="flex flex-col items-end gap-0.5">
                        <AccountStatusBadge status={acctStatus} />
                        {ins.loginIdentifier && (
                          <span className="max-w-[140px] truncate font-mono text-[10px] text-slate-400">
                            {ins.loginIdentifier}
                          </span>
                        )}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <select
                      aria-label={`Availability for ${ins.name}`}
                      value={ins.status}
                      onChange={(e) => {
                        const next = e.target.value as InstructorStatus;
                        if (dataSource === "api") {
                          void handleToggleAccount(ins, next !== "Off Duty" && next !== "On Leave");
                        } else {
                          updateInstructor(ins.id, { status: next });
                        }
                      }}
                      className="h-7 rounded border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700"
                    >
                      <option value="On Shift">On Shift</option>
                      <option value="Available">Available</option>
                      <option value="Off Duty">Off Duty</option>
                      <option value="On Leave">On Leave</option>
                    </select>
                    <div className="flex items-center gap-1">
                      {acctStatus === "Not Created" ? (
                        <button
                          type="button"
                          onClick={() => openEdit(ins, true)}
                          title="Create login credentials"
                          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-[#176B87]/30 bg-[#176B87]/5 px-2 text-[10px] font-semibold text-[#176B87] hover:bg-[#176B87]/10"
                        >
                          <UserCheck className="h-3 w-3" /> Enable Login
                        </button>
                      ) : acctStatus === "Active" ? (
                        <button
                          type="button"
                          onClick={() => void handleToggleAccount(ins, false)}
                          title="Deactivate login account"
                          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 text-[10px] font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          <UserX className="h-3 w-3" /> Deactivate
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleToggleAccount(ins, true)}
                          title="Activate login account"
                          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2 text-[10px] font-semibold text-teal-700 hover:bg-teal-100"
                        >
                          <UserCheck className="h-3 w-3" /> Activate
                        </button>
                      )}
                      <button type="button" onClick={() => setViewingId(ins.id)} title="View profile" className="cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-700"><Eye className="h-3.5 w-3.5" /></button>
                      <button type="button" onClick={() => openEdit(ins)} title="Edit" className="cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"><Pencil className="h-3.5 w-3.5" /></button>
                      <button type="button" onClick={() => setDeleteId(ins.id)} title="Delete" className="cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Add / Edit Modal */}
      <ModalShell
        open={formOpen}
        onClose={closeModal}
        title={confirmation ? "Account Confirmation" : editing ? "Edit Instructor" : "Add Instructor"}
        size="lg"
      >
        {confirmation ? (
          <AccountCreatedConfirmation
            roleLabel="Instructor"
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
              <div><label className="text-xs font-semibold text-slate-700">Phone Number *</label><input className={inputCls} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
              <div><label className="text-xs font-semibold text-slate-700">Email</label><input type="email" className={inputCls} value={form.email} onChange={(e) => { setForm({ ...form, email: e.target.value }); if (!loginIdentifier) setLoginIdentifier(e.target.value); }} /></div>
              <div><label className="text-xs font-semibold text-slate-700">Vehicle Type / Specialty</label><input className={inputCls} value={form.specialty} onChange={(e) => setForm({ ...form, specialty: e.target.value })} placeholder="Car Learner, Two-Wheeler, etc." /></div>
              <div><label className="text-xs font-semibold text-slate-700">Shift Start</label><input type="time" className={inputCls} value={form.shiftStart} onChange={(e) => setForm({ ...form, shiftStart: e.target.value })} /></div>
              <div><label className="text-xs font-semibold text-slate-700">Shift End</label><input type="time" className={inputCls} value={form.shiftEnd} onChange={(e) => setForm({ ...form, shiftEnd: e.target.value })} /></div>
              <div><label className="text-xs font-semibold text-slate-700">Assigned Vehicle</label><select className={inputCls} value={form.assignedVehicleId} onChange={(e) => setForm({ ...form, assignedVehicleId: e.target.value })}><option value="">Unassigned</option>{vehicles.map((v) => <option key={v.id} value={v.id}>{v.reg} — {v.model}</option>)}</select></div>
              <div><label className="text-xs font-semibold text-slate-700">Status</label><select className={inputCls} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as InstructorStatus })}><option>On Shift</option><option>Available</option><option>Off Duty</option><option>On Leave</option></select></div>
              <div><label className="text-xs font-semibold text-slate-700">Experience (years)</label><input type="number" className={inputCls} value={form.experienceYears} onChange={(e) => setForm({ ...form, experienceYears: e.target.value })} /></div>
              <div><label className="text-xs font-semibold text-slate-700">Rating (1–5)</label><input type="number" step="0.1" min="1" max="5" className={inputCls} value={form.rating} onChange={(e) => setForm({ ...form, rating: e.target.value })} /></div>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Working Days</label>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {WEEK_DAYS.map((day) => (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleDay(day)}
                    className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium ${form.workingDays.includes(day) ? "border-[#176B87]/40 bg-[#176B87]/10 text-[#176B87]" : "border-slate-200 bg-white text-slate-500"}`}
                  >
                    {day}
                  </button>
                ))}
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
              <input type="checkbox" checked={form.isWoman} onChange={(e) => setForm({ ...form, isWoman: e.target.checked })} />
              Woman instructor (available for preference requests)
            </label>

            <AccountCredentialsFields
              roleLabel="Instructor"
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
                {saving ? "Saving..." : editing ? "Save Changes" : "Save Instructor"}
              </button>
            </div>
          </form>
        )}
      </ModalShell>

      {/* Profile Modal */}
      <ModalShell
        open={Boolean(viewingIns)}
        onClose={() => setViewingId(null)}
        title={viewingIns ? viewingIns.name : ""}
        subtitle={viewingIns ? `${viewingIns.specialty} • ${formatShiftLabel(viewingIns.shiftStart, viewingIns.shiftEnd)}` : ""}
        size="lg"
      >
        {viewingIns && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="flex items-center gap-1.5 text-slate-700"><Phone className="h-3.5 w-3.5 text-slate-400" /> {viewingIns.phone}</p>
              {viewingIns.email && <p className="flex items-center gap-1.5 text-slate-700"><Mail className="h-3.5 w-3.5 text-slate-400" /> {viewingIns.email}</p>}
              <StatusPill label={viewingIns.status} />
              <AccountStatusBadge status={viewingIns.accountStatus ?? "Not Created"} />
              {viewingIns.loginIdentifier && (
                <span className="font-mono text-[10px] text-slate-500">
                  Login: {viewingIns.loginIdentifier}
                </span>
              )}
              <span className="ml-auto inline-flex items-center gap-1 font-semibold text-amber-600"><Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" /> {viewingIns.rating.toFixed(1)}</span>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[11px] text-slate-500">Assigned Students</p>
                <p className="mt-1 text-xl font-bold text-slate-900">{viewingStudents.length}</p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[11px] text-slate-500">Total Lessons</p>
                <p className="mt-1 text-xl font-bold text-slate-900">{viewingLessons.length}</p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[11px] text-slate-500">Completion Rate</p>
                <p className="mt-1 text-xl font-bold text-teal-700">
                  {viewingLessons.length === 0 ? 0 : Math.round((viewingLessons.filter((l) => l.status === "Completed").length / viewingLessons.length) * 100)}%
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <h3 className="mb-2 font-bold uppercase tracking-wider text-slate-500">Assigned Students</h3>
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {viewingStudents.length === 0 ? <li className="px-3 py-4 text-center text-slate-400">None assigned.</li> : viewingStudents.map((s) => (
                    <li key={s.id} className="flex items-center justify-between px-3 py-2">
                      <div><p className="font-semibold text-slate-800">{s.name}</p><p className="text-[10px] text-slate-500">{s.course}</p></div>
                      <span className="font-semibold text-slate-600">{s.lessonsDone}/{s.lessonsTotal}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="mb-2 font-bold uppercase tracking-wider text-slate-500">Assigned Lessons</h3>
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {viewingLessons.length === 0 ? <li className="px-3 py-4 text-center text-slate-400">No lessons yet.</li> : viewingLessons.map((l) => (
                    <li key={l.id} className="flex items-center justify-between px-3 py-2">
                      <div><p className="font-semibold text-slate-800">{l.student}</p><p className="text-[10px] text-slate-500">{formatDateShort(l.date)} • {formatTime12h(l.startTime)}</p></div>
                      <StatusPill label={l.status} />
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </ModalShell>

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Delete instructor?"
        description={deleteTarget ? `Remove ${deleteTarget.name} from your instructors list?` : ""}
        confirmLabel="Delete"
        onCancel={() => setDeleteId(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
