"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Eye,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { AccountStatusBadge } from "@/components/shared/AccountStatusBadge";
import {
  formatDateShort,
  formatINR,
  formatTime12h,
  getSkillAverage,
  getTodayISO,
  SKILL_LABELS,
} from "@/services/owner-mock.service";
import { StudentRecord, StudentStatus } from "@/types/owner";
import { ConfirmDialog } from "../ConfirmDialog";
import { ModalShell } from "../ModalShell";
import { useOwnerStore } from "../OwnerStoreProvider";
import { StatusPill } from "../StatusPill";

const inputCls =
  "mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

const PAGE_SIZE = 6;

export function StudentsModule() {
  const {
    students,
    courses,
    instructors,
    payments,
    lessons,
    attendance,
    globalSearch,
    getStudentBalance,
    addStudent,
    updateStudent,
    deleteStudent,
    openQuickAction,
  } = useOwnerStore();

  const [search, setSearch] = useState("");
  const [courseFilter, setCourseFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState<"All" | StudentStatus>("All");
  const [feeFilter, setFeeFilter] = useState<"All" | "Paid" | "Part Paid" | "Pending">("All");
  const [sortBy, setSortBy] = useState<"name" | "enrolledDate" | "lessonsDone" | "pending">("enrolledDate");
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StudentRecord | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    address: "",
    courseId: "",
    enrolledDate: getTodayISO(),
    totalFee: "7500",
    lessonsTotal: "20",
    instructorId: "",
    status: "Active" as StudentStatus,
    notes: "",
  });

  const filtered = useMemo(() => {
    const q = (search || globalSearch).trim().toLowerCase();
    const list = students.filter((s) => {
      const bal = getStudentBalance(s.id);
      if (courseFilter !== "All" && s.courseId !== courseFilter) return false;
      if (statusFilter !== "All" && s.status !== statusFilter) return false;
      if (feeFilter !== "All" && bal.feeStatus !== feeFilter) return false;
      if (!q) return true;
      return `${s.id} ${s.name} ${s.phone} ${s.email} ${s.course}`.toLowerCase().includes(q);
    });

    return [...list].sort((a, b) => {
      if (sortBy === "pending") {
        const av = getStudentBalance(a.id).pendingBalance;
        const bv = getStudentBalance(b.id).pendingBalance;
        return sortAsc ? av - bv : bv - av;
      }
      if (sortBy === "lessonsDone") {
        return sortAsc ? a.lessonsDone - b.lessonsDone : b.lessonsDone - a.lessonsDone;
      }
      const av = a[sortBy].toLowerCase();
      const bv = b[sortBy].toLowerCase();
      return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
    });
  }, [students, search, globalSearch, courseFilter, statusFilter, feeFilter, sortBy, sortAsc, getStudentBalance]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const openAdd = () => {
    const defaultCourse = courses.find((c) => c.status === "Active") ?? courses[0];
    setEditing(null);
    setError(null);
    setForm({
      name: "",
      phone: "",
      email: "",
      address: "",
      courseId: defaultCourse?.id ?? "",
      enrolledDate: getTodayISO(),
      totalFee: String(defaultCourse?.fee ?? 7500),
      lessonsTotal: String(defaultCourse?.totalLessons ?? 20),
      instructorId: instructors[0]?.id ?? "",
      status: "Active",
      notes: "",
    });
    setFormOpen(true);
  };

  const openEdit = (s: StudentRecord) => {
    setEditing(s);
    setError(null);
    setForm({
      name: s.name,
      phone: s.phone,
      email: s.email,
      address: s.address,
      courseId: s.courseId,
      enrolledDate: s.enrolledDate,
      totalFee: String(s.totalFee),
      lessonsTotal: String(s.lessonsTotal),
      instructorId: s.instructorId ?? "",
      status: s.status,
      notes: s.notes ?? "",
    });
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return setError("Student name is required.");
    const digits = form.phone.replace(/\D/g, "");
    if (!/^\d{10}$/.test(digits)) return setError("Enter a valid 10-digit mobile number.");
    const course = courses.find((c) => c.id === form.courseId) ?? courses[0];
    if (!course) return setError("Please create or choose a course.");

    const payload = {
      name: form.name.trim(),
      phone: digits,
      email: form.email.trim(),
      address: form.address.trim(),
      courseId: course.id,
      course: course.name,
      enrolledDate: form.enrolledDate || getTodayISO(),
      totalFee: Math.max(0, Number(form.totalFee) || course.fee),
      lessonsTotal: Math.max(1, Number(form.lessonsTotal) || course.totalLessons),
      instructorId: form.instructorId || undefined,
      status: form.status,
      notes: form.notes.trim(),
    };

    if (editing) {
      updateStudent(editing.id, payload);
    } else {
      addStudent({ ...payload, lessonsDone: 0 });
    }
    setFormOpen(false);
  };

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) setSortAsc((p) => !p);
    else {
      setSortBy(col);
      setSortAsc(true);
    }
  };

  const viewingStudent = students.find((s) => s.id === viewingId) ?? null;
  const viewingBal = viewingStudent ? getStudentBalance(viewingStudent.id) : null;
  const viewingPayments = viewingStudent
    ? payments.filter((p) => p.studentId === viewingStudent.id)
    : [];
  const viewingLessons = viewingStudent
    ? lessons.filter((l) => l.studentId === viewingStudent.id)
    : [];
  const viewingAttendance = viewingStudent
    ? attendance.filter((a) => a.studentId === viewingStudent.id)
    : [];
  const deleteTarget = students.find((s) => s.id === deleteId);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-slate-900">Student Management</h1>
          <p className="text-xs text-slate-500">
            {students.length} enrolled learners • Manage profiles, enrollments, fees &amp; progress
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Student</span>
        </button>
      </div>

      {/* Filters */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, phone, ID..."
              className="h-8.5 w-full rounded-lg border border-slate-200 bg-[#F6F7F9] pl-8 pr-3 text-xs outline-none focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <select
            aria-label="Filter by course"
            value={courseFilter}
            onChange={(e) => {
              setCourseFilter(e.target.value);
              setPage(1);
            }}
            className="h-8.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 outline-none focus:border-indigo-400"
          >
            <option value="All">All Courses</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as typeof statusFilter);
              setPage(1);
            }}
            className="h-8.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 outline-none focus:border-indigo-400"
          >
            <option value="All">All Status</option>
            <option value="Active">Active</option>
            <option value="Completed">Completed</option>
            <option value="Pending Docs">Pending Docs</option>
            <option value="Inactive">Inactive</option>
          </select>

          <select
            aria-label="Filter by fee status"
            value={feeFilter}
            onChange={(e) => {
              setFeeFilter(e.target.value as typeof feeFilter);
              setPage(1);
            }}
            className="h-8.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 outline-none focus:border-indigo-400"
          >
            <option value="All">All Fee Status</option>
            <option value="Paid">Paid</option>
            <option value="Part Paid">Part Paid</option>
            <option value="Pending">Pending</option>
          </select>
        </div>

        {/* Table */}
        <div className="mt-3.5 overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-3.5 py-2.5">
                  <button type="button" onClick={() => toggleSort("name")} className="inline-flex cursor-pointer items-center gap-1 hover:text-slate-800">
                    Student <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3.5 py-2.5">Course</th>
                <th className="px-3.5 py-2.5">Contact</th>
                <th className="px-3.5 py-2.5">
                  <button type="button" onClick={() => toggleSort("lessonsDone")} className="inline-flex cursor-pointer items-center gap-1 hover:text-slate-800">
                    Progress <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3.5 py-2.5 text-right">
                  <button type="button" onClick={() => toggleSort("pending")} className="inline-flex cursor-pointer items-center gap-1 hover:text-slate-800">
                    Fee Due <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3.5 py-2.5">Status / Access</th>
                <th className="px-3.5 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagedRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3.5 py-10 text-center text-slate-500">
                    No students match your filters.
                  </td>
                </tr>
              ) : (
                pagedRows.map((s) => {
                  const bal = getStudentBalance(s.id);
                  const pct = Math.min(100, Math.round((s.lessonsDone / Math.max(s.lessonsTotal, 1)) * 100));
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/80">
                      <td className="px-3.5 py-2.5">
                        <button
                          type="button"
                          onClick={() => setViewingId(s.id)}
                          className="cursor-pointer text-left font-semibold text-slate-900 hover:text-indigo-700"
                        >
                          {s.name}
                        </button>
                        <p className="font-mono text-[10px] text-slate-400">
                          {s.id} • {formatDateShort(s.enrolledDate)}
                        </p>
                      </td>
                      <td className="px-3.5 py-2.5 font-medium text-slate-700">{s.course}</td>
                      <td className="px-3.5 py-2.5">
                        <p className="font-mono text-[11px] text-slate-700">{s.phone}</p>
                        {s.email && <p className="truncate text-[10px] text-slate-400">{s.email}</p>}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="w-28">
                          <div className="flex justify-between text-[10px] font-medium text-slate-600">
                            <span>{s.lessonsDone}/{s.lessonsTotal}</span>
                            <span>{pct}%</span>
                          </div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                            <div className="h-full rounded-full bg-teal-500" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        <p className={`font-semibold tabular-nums ${bal.pendingBalance > 0 ? "text-rose-600" : "text-teal-700"}`}>
                          {formatINR(bal.pendingBalance)}
                        </p>
                        <p className="text-[10px] text-slate-400">of {formatINR(bal.totalFee)}</p>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="flex flex-col items-start gap-1">
                          <StatusPill label={s.status} />
                          <AccountStatusBadge status={s.accountStatus ?? "Login Not Created"} />
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button type="button" onClick={() => setViewingId(s.id)} title="View profile" className="cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-700">
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button type="button" onClick={() => openEdit(s)} title="Edit student" className="cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900">
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button type="button" onClick={() => setDeleteId(s.id)} title="Delete student" className="cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Showing {filtered.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–
            {Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length} students
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-slate-200 px-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <span className="px-2 font-semibold text-slate-700">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-slate-200 px-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Add / Edit Student Modal */}
      <ModalShell
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Student (${editing.id})` : "Add New Student"}
        size="lg"
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          {error && (
            <p className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" /> {error}
            </p>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-slate-700">Full Name *</label>
              <input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Student full name" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Mobile Number *</label>
              <input className={inputCls} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="10-digit mobile" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Email</label>
              <input type="email" className={inputCls} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="email@example.com" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Enrolled Date</label>
              <input type="date" className={inputCls} value={form.enrolledDate} onChange={(e) => setForm({ ...form, enrolledDate: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-700">Address / Pick-up Area</label>
            <input className={inputCls} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Street, area, city" />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="text-xs font-semibold text-slate-700">Course *</label>
              <select
                className={inputCls}
                value={form.courseId}
                onChange={(e) => {
                  const c = courses.find((x) => x.id === e.target.value);
                  setForm({
                    ...form,
                    courseId: e.target.value,
                    totalFee: String(c?.fee ?? form.totalFee),
                    lessonsTotal: String(c?.totalLessons ?? form.lessonsTotal),
                  });
                }}
              >
                {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Total Fee (₹)</label>
              <input type="number" className={inputCls} value={form.totalFee} onChange={(e) => setForm({ ...form, totalFee: e.target.value })} />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Total Lessons</label>
              <input type="number" className={inputCls} value={form.lessonsTotal} onChange={(e) => setForm({ ...form, lessonsTotal: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-slate-700">Assigned Instructor</label>
              <select className={inputCls} value={form.instructorId} onChange={(e) => setForm({ ...form, instructorId: e.target.value })}>
                <option value="">Unassigned</option>
                {instructors.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Status</label>
              <select className={inputCls} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as StudentStatus })}>
                <option value="Active">Active</option>
                <option value="Pending Docs">Pending Docs</option>
                <option value="Completed">Completed</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-700">Notes</label>
            <textarea rows={2} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Preferences, pending documents, etc." />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="h-9 cursor-pointer rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50">Cancel</button>
            <button type="submit" className="h-9 cursor-pointer rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-indigo-700">
              {editing ? "Save Changes" : "Create Student"}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Complete Student Profile Modal */}
      <ModalShell
        open={Boolean(viewingStudent)}
        onClose={() => setViewingId(null)}
        title={viewingStudent ? viewingStudent.name : ""}
        subtitle={viewingStudent ? `${viewingStudent.id} • Enrolled ${formatDateShort(viewingStudent.enrolledDate)}` : ""}
        size="xl"
      >
        {viewingStudent && viewingBal && (
          <div className="space-y-5">
            {/* Top summary */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">Contact &amp; Course</span>
                  <StatusPill label={viewingStudent.status} />
                </div>
                <p className="flex items-center gap-2 text-slate-700"><Phone className="h-3.5 w-3.5 text-slate-400" /> {viewingStudent.phone}</p>
                {viewingStudent.email && <p className="flex items-center gap-2 text-slate-700"><Mail className="h-3.5 w-3.5 text-slate-400" /> {viewingStudent.email}</p>}
                {viewingStudent.address && <p className="flex items-center gap-2 text-slate-700"><MapPin className="h-3.5 w-3.5 text-slate-400" /> {viewingStudent.address}</p>}
                <p className="pt-1 text-slate-500">Course: <strong className="text-slate-900">{viewingStudent.course}</strong></p>
                <p className="text-slate-500">
                  Instructor:{" "}
                  <strong className="text-slate-900">
                    {instructors.find((i) => i.id === viewingStudent.instructorId)?.name ?? "Unassigned"}
                  </strong>
                </p>
                <div className="flex items-center justify-between border-t border-slate-200/70 pt-2">
                  <span className="text-slate-500">Account Access</span>
                  <AccountStatusBadge status={viewingStudent.accountStatus ?? "Login Not Created"} />
                </div>
                <p className="text-[10px] text-slate-500">
                  Students activate their own login via <code>/auth/student-signup</code> after admission.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">Fee Summary</span>
                  <StatusPill label={viewingBal.feeStatus} />
                </div>
                <div className="flex justify-between"><span className="text-slate-500">Course Fee</span><span className="font-semibold">{formatINR(viewingBal.totalFee)}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Paid (School Fee)</span><span className="font-semibold text-teal-700">{formatINR(viewingBal.paidSchoolFee)}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">GST Paid</span><span>{formatINR(viewingBal.paidGst)}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Govt / RTO Fee</span><span>{formatINR(viewingBal.paidGovtFee)}</span></div>
                <div className="flex justify-between border-t border-slate-100 pt-2"><span className="font-semibold text-slate-700">Pending Balance</span><span className="font-bold text-rose-600">{formatINR(viewingBal.pendingBalance)}</span></div>
                <button
                  type="button"
                  onClick={() => openQuickAction("record-payment", viewingStudent.id)}
                  className="mt-2 inline-flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-slate-900 text-[11px] font-semibold text-white hover:bg-indigo-700"
                >
                  <CreditCard className="h-3.5 w-3.5" /> Record Payment
                </button>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">Driving Progress</span>
                  <span className="font-bold text-indigo-700">{getSkillAverage(viewingStudent.skills)}% avg</span>
                </div>
                <p className="mt-1 text-slate-500">
                  Lessons: <strong className="text-slate-900">{viewingStudent.lessonsDone}</strong> / {viewingStudent.lessonsTotal} completed
                </p>
                <div className="mt-2.5 space-y-1.5">
                  {SKILL_LABELS.map(({ key, label }) => (
                    <div key={key}>
                      <div className="flex justify-between text-[10px] text-slate-600">
                        <span>{label}</span>
                        <span>{viewingStudent.skills[key]}%</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-indigo-500" style={{ width: `${viewingStudent.skills[key]}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Payments History */}
            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Payment History ({viewingPayments.length})</h3>
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] font-semibold uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Receipt</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2 text-right">School Fee</th>
                      <th className="px-3 py-2 text-right">GST</th>
                      <th className="px-3 py-2 text-right">Govt Fee</th>
                      <th className="px-3 py-2">Mode</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {viewingPayments.length === 0 ? (
                      <tr><td colSpan={6} className="px-3 py-4 text-center text-slate-400">No payments recorded yet.</td></tr>
                    ) : viewingPayments.map((p) => (
                      <tr key={p.id}>
                        <td className="px-3 py-2 font-mono font-semibold">{p.receipt}</td>
                        <td className="px-3 py-2 text-slate-600">{formatDateShort(p.date)}</td>
                        <td className="px-3 py-2 text-right font-semibold">{formatINR(p.schoolFee)}</td>
                        <td className="px-3 py-2 text-right text-slate-500">{formatINR(p.gstAmount)}</td>
                        <td className="px-3 py-2 text-right text-slate-500">{formatINR(p.govtFee)}</td>
                        <td className="px-3 py-2 text-slate-600">{p.mode}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Lessons & Attendance */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Scheduled Lessons ({viewingLessons.length})</h3>
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-xs">
                  {viewingLessons.length === 0 ? (
                    <li className="px-3 py-4 text-center text-slate-400">No lessons scheduled yet.</li>
                  ) : viewingLessons.map((l) => (
                    <li key={l.id} className="flex items-center justify-between px-3 py-2">
                      <div>
                        <p className="font-semibold text-slate-800">{formatDateShort(l.date)} • {formatTime12h(l.startTime)}</p>
                        <p className="text-[11px] text-slate-500">{l.instructor} • {l.vehicle}</p>
                      </div>
                      <StatusPill label={l.status} />
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Attendance Log ({viewingAttendance.length})</h3>
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-xs">
                  {viewingAttendance.length === 0 ? (
                    <li className="px-3 py-4 text-center text-slate-400">No attendance logged yet.</li>
                  ) : viewingAttendance.map((a) => (
                    <li key={a.id} className="flex items-start justify-between gap-2 px-3 py-2">
                      <div>
                        <p className="font-semibold text-slate-800">{formatDateShort(a.date)}</p>
                        <p className="text-[11px] text-slate-500">{a.feedback || "No feedback"}</p>
                      </div>
                      <StatusPill label={a.status} />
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
        title="Delete student record?"
        description={deleteTarget ? `Permanently remove ${deleteTarget.name} (${deleteTarget.id}) from your demo roster?` : ""}
        confirmLabel="Delete Student"
        onCancel={() => setDeleteId(null)}
        onConfirm={() => {
          if (deleteId) deleteStudent(deleteId);
          setDeleteId(null);
        }}
      />
    </div>
  );
}

