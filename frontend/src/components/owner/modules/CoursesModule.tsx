"use client";

import React, { useMemo, useState } from "react";
import { AlertCircle, BookOpen, Pencil, Plus, Trash2, Users } from "lucide-react";
import { formatINR } from "@/services/owner-mock.service";
import { CourseCategory, CourseRecord } from "@/types/owner";
import { ConfirmDialog } from "../ConfirmDialog";
import { ModalShell } from "../ModalShell";
import { useOwnerStore } from "../OwnerStoreProvider";
import { StatusPill } from "../StatusPill";

const inputCls =
  "mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

const CATEGORIES: CourseCategory[] = [
  "Two-Wheeler",
  "Car Learner",
  "Car + Licence",
  "Refresher",
];

export function CoursesModule() {
  const { courses, students, globalSearch, addCourse, updateCourse, deleteCourse } = useOwnerStore();

  const [categoryFilter, setCategoryFilter] = useState<"All" | CourseCategory>("All");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CourseRecord | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: "",
    category: "Car Learner" as CourseCategory,
    description: "",
    fee: "7500",
    durationDays: "28",
    durationLabel: "20 lessons × 45 min",
    totalLessons: "20",
    lessonDurationMin: "45",
    includes: "",
    status: "Active" as "Active" | "Inactive",
  });

  const filtered = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return courses.filter((c) => {
      if (categoryFilter !== "All" && c.category !== categoryFilter) return false;
      if (!q) return true;
      return `${c.name} ${c.category} ${c.description} ${c.includes}`.toLowerCase().includes(q);
    });
  }, [courses, categoryFilter, globalSearch]);

  const openAdd = () => {
    setEditing(null);
    setError(null);
    setForm({
      name: "",
      category: "Car Learner",
      description: "",
      fee: "7500",
      durationDays: "28",
      durationLabel: "20 lessons × 45 min",
      totalLessons: "20",
      lessonDurationMin: "45",
      includes: "",
      status: "Active",
    });
    setFormOpen(true);
  };

  const openEdit = (c: CourseRecord) => {
    setEditing(c);
    setError(null);
    setForm({
      name: c.name,
      category: c.category,
      description: c.description,
      fee: String(c.fee),
      durationDays: String(c.durationDays),
      durationLabel: c.durationLabel,
      totalLessons: String(c.totalLessons),
      lessonDurationMin: String(c.lessonDurationMin),
      includes: c.includes,
      status: c.status,
    });
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return setError("Course name is required.");
    const fee = Number(form.fee);
    if (Number.isNaN(fee) || fee < 0) return setError("Enter a valid fee.");
    const totalLessons = Math.max(1, Number(form.totalLessons) || 1);
    const lessonDurationMin = Math.max(15, Number(form.lessonDurationMin) || 30);

    const payload = {
      name: form.name.trim(),
      category: form.category,
      description: form.description.trim(),
      fee,
      durationDays: Math.max(1, Number(form.durationDays) || 14),
      durationLabel: form.durationLabel.trim() || `${totalLessons} lessons × ${lessonDurationMin} min`,
      totalLessons,
      lessonDurationMin,
      includes: form.includes.trim(),
      status: form.status,
    };

    if (editing) updateCourse(editing.id, payload);
    else addCourse(payload);
    setFormOpen(false);
  };

  const viewingCourse = courses.find((c) => c.id === viewingId) ?? null;
  const enrolledInViewing = viewingCourse ? students.filter((s) => s.courseId === viewingCourse.id) : [];
  const deleteTarget = courses.find((c) => c.id === deleteId);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-slate-900">Course Management</h1>
          <p className="text-xs text-slate-500">
            Configure driving packages, pricing, lesson counts &amp; active status
          </p>
        </div>
        <button type="button" onClick={openAdd} className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-indigo-700">
          <Plus className="h-3.5 w-3.5" /> Create Course
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(["All", ...CATEGORIES] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold ${
              categoryFilter === cat
                ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {filtered.length === 0 ? (
          <div className="col-span-full rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <BookOpen className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-slate-700">No courses found</p>
            <p className="mt-1 text-xs text-slate-500">
              {courses.length === 0
                ? "Create your first driving course package to start enrolling students."
                : "Try changing the category filter or search term."}
            </p>
            <button
              type="button"
              onClick={openAdd}
              className="mt-4 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" /> Create Course
            </button>
          </div>
        ) : filtered.map((c) => {
          const enrolled = students.filter((s) => s.courseId === c.id).length;
          return (
            <article key={c.id} className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-colors hover:border-indigo-200">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                    <BookOpen className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">{c.name}</h2>
                    <p className="text-[11px] font-medium text-slate-500">{c.category} • {c.durationDays} days</p>
                  </div>
                </div>
                <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-sm font-bold text-indigo-700 tabular-nums">
                  {formatINR(c.fee)}
                </span>
              </div>

              <p className="mt-3 text-xs text-slate-600">{c.description || "Structured practical and road-safety training."}</p>

              <dl className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs">
                <div><dt className="text-[10px] uppercase text-slate-400">Lessons</dt><dd className="font-semibold text-slate-800">{c.totalLessons} × {c.lessonDurationMin} min</dd></div>
                <div><dt className="text-[10px] uppercase text-slate-400">Enrolled</dt><dd className="font-semibold text-teal-700">{enrolled} student{enrolled === 1 ? "" : "s"}</dd></div>
              </dl>

              {c.includes && <p className="mt-2.5 text-[11px] text-slate-500"><strong>Includes:</strong> {c.includes}</p>}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <div className="flex items-center gap-2">
                  <StatusPill label={c.status} />
                  <button
                    type="button"
                    onClick={() => updateCourse(c.id, { status: c.status === "Active" ? "Inactive" : "Active" })}
                    className="cursor-pointer text-[11px] font-semibold text-slate-500 hover:text-indigo-700"
                  >
                    Set {c.status === "Active" ? "Inactive" : "Active"}
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => setViewingId(c.id)} className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-slate-200 px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50">
                    <Users className="h-3 w-3" /> Roster
                  </button>
                  <button type="button" onClick={() => openEdit(c)} title="Edit" className="cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"><Pencil className="h-3.5 w-3.5" /></button>
                  <button type="button" onClick={() => setDeleteId(c.id)} title="Delete" className="cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Add / Edit Modal */}
      <ModalShell open={formOpen} onClose={() => setFormOpen(false)} title={editing ? "Edit Course" : "Create New Course"} size="lg">
        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          {error && (
            <p className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" /> {error}
            </p>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div><label className="text-xs font-semibold text-slate-700">Course Name *</label><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g., Car Learner Express" /></div>
            <div><label className="text-xs font-semibold text-slate-700">Category</label><select className={inputCls} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as CourseCategory })}>{CATEGORIES.map((cat) => <option key={cat}>{cat}</option>)}</select></div>
            <div><label className="text-xs font-semibold text-slate-700">Course Fee (₹)</label><input type="number" className={inputCls} value={form.fee} onChange={(e) => setForm({ ...form, fee: e.target.value })} /></div>
            <div><label className="text-xs font-semibold text-slate-700">Duration (days)</label><input type="number" className={inputCls} value={form.durationDays} onChange={(e) => setForm({ ...form, durationDays: e.target.value })} /></div>
            <div><label className="text-xs font-semibold text-slate-700">Total Lessons</label><input type="number" className={inputCls} value={form.totalLessons} onChange={(e) => setForm({ ...form, totalLessons: e.target.value })} /></div>
            <div><label className="text-xs font-semibold text-slate-700">Lesson Duration (min)</label><input type="number" className={inputCls} value={form.lessonDurationMin} onChange={(e) => setForm({ ...form, lessonDurationMin: e.target.value })} /></div>
          </div>
          <div><label className="text-xs font-semibold text-slate-700">Description</label><textarea rows={2} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div><label className="text-xs font-semibold text-slate-700">Includes</label><input className={inputCls} value={form.includes} onChange={(e) => setForm({ ...form, includes: e.target.value })} placeholder="Home pick-up, theory class..." /></div>
            <div><label className="text-xs font-semibold text-slate-700">Status</label><select className={inputCls} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as "Active" | "Inactive" })}><option value="Active">Active</option><option value="Inactive">Inactive</option></select></div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="h-9 cursor-pointer rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700">Cancel</button>
            <button type="submit" className="h-9 cursor-pointer rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-indigo-700">Save Course</button>
          </div>
        </form>
      </ModalShell>

      {/* Enrolled Students Modal */}
      <ModalShell
        open={Boolean(viewingCourse)}
        onClose={() => setViewingId(null)}
        title={viewingCourse ? `${viewingCourse.name} — Enrollments` : ""}
        subtitle={`${enrolledInViewing.length} student(s) currently enrolled`}
      >
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-xs">
          {enrolledInViewing.length === 0 ? (
            <li className="px-3 py-6 text-center text-slate-400">No students enrolled in this course yet.</li>
          ) : enrolledInViewing.map((s) => (
            <li key={s.id} className="flex items-center justify-between px-3.5 py-2.5">
              <div>
                <p className="font-semibold text-slate-900">{s.name}</p>
                <p className="font-mono text-[10px] text-slate-500">{s.phone}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-600">{s.lessonsDone}/{s.lessonsTotal}</span>
                <StatusPill label={s.status} />
              </div>
            </li>
          ))}
        </ul>
      </ModalShell>

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Delete course?"
        description={deleteTarget ? `Remove "${deleteTarget.name}"? Existing enrolled students keep their record.` : ""}
        confirmLabel="Delete"
        onCancel={() => setDeleteId(null)}
        onConfirm={() => {
          if (deleteId) deleteCourse(deleteId);
          setDeleteId(null);
        }}
      />
    </div>
  );
}

