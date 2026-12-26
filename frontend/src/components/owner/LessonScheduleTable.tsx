"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpDown, Eye, Pencil, Plus, Search, Trash2 } from "lucide-react";
import {
  formatTime12h,
  getTodayISO,
  getTomorrowISO,
} from "@/services/owner-mock.service";
import { LessonStatus } from "@/types/owner";
import { ConfirmDialog } from "./ConfirmDialog";
import { useOwnerStore } from "./OwnerStoreProvider";
import { StatusPill } from "./StatusPill";

export function LessonScheduleTable({ compact = false }: { compact?: boolean }) {
  const {
    lessons,
    globalSearch,
    openQuickAction,
    setViewingLesson,
    setEditingLesson,
    updateLesson,
    cancelLesson,
  } = useOwnerStore();

  const [localSearch, setLocalSearch] = useState("");
  const [dateFilter, setDateFilter] = useState<"all" | "today" | "tomorrow">("all");
  const [statusFilter, setStatusFilter] = useState<"All" | LessonStatus>("All");
  const [sortBy, setSortBy] = useState<"startTime" | "student" | "instructor" | "status">("startTime");
  const [sortAsc, setSortAsc] = useState(true);
  const [cancelTarget, setCancelTarget] = useState<string | null>(null);

  const today = getTodayISO();
  const tomorrow = getTomorrowISO();

  const filtered = useMemo(() => {
    const q = (localSearch || globalSearch).trim().toLowerCase();
    const list = lessons.filter((l) => {
      if (dateFilter === "today" && l.date !== today) return false;
      if (dateFilter === "tomorrow" && l.date !== tomorrow) return false;
      if (statusFilter !== "All" && l.status !== statusFilter) return false;
      if (!q) return true;
      return (
        l.student.toLowerCase().includes(q) ||
        l.instructor.toLowerCase().includes(q) ||
        l.vehicle.toLowerCase().includes(q) ||
        l.course.toLowerCase().includes(q)
      );
    });

    const sorted = [...list].sort((a, b) => {
      const av = `${a.date} ${a[sortBy]}`.toLowerCase();
      const bv = `${b.date} ${b[sortBy]}`.toLowerCase();
      if (av < bv) return sortAsc ? -1 : 1;
      if (av > bv) return sortAsc ? 1 : -1;
      return 0;
    });

    return compact ? sorted.slice(0, 6) : sorted;
  }, [lessons, localSearch, globalSearch, dateFilter, statusFilter, sortBy, sortAsc, today, tomorrow, compact]);

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) setSortAsc((p) => !p);
    else {
      setSortBy(col);
      setSortAsc(true);
    }
  };

  const cancelLessonObj = lessons.find((l) => l.id === cancelTarget);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Today&apos;s Lesson Schedule
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {filtered.length} lessons shown • Conflict-checked &amp; synced with progress
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/owner/bookings"
            className="text-xs font-semibold text-indigo-700 hover:underline"
          >
            Open Calendar
          </Link>
          <button
            type="button"
            onClick={() => openQuickAction("schedule-lesson")}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white transition-colors hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Lesson</span>
          </button>
        </div>
      </div>

      <div className="mt-3.5 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="search"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Filter lessons..."
            className="h-8 w-full rounded-lg border border-slate-200 bg-[#F6F7F9] pl-8 pr-2.5 text-xs text-slate-800 outline-none focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        <select
          aria-label="Filter by date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value as typeof dateFilter)}
          className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 outline-none focus:border-indigo-400"
        >
          <option value="all">All Dates</option>
          <option value="today">Today</option>
          <option value="tomorrow">Tomorrow</option>
        </select>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 outline-none focus:border-indigo-400"
        >
          <option value="All">All Status</option>
          <option value="Scheduled">Scheduled</option>
          <option value="In Progress">In Progress</option>
          <option value="Completed">Completed</option>
          <option value="Cancelled">Cancelled</option>
        </select>
      </div>

      <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full min-w-[740px] border-collapse text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-3.5 py-2.5">
                <button type="button" onClick={() => toggleSort("student")} className="inline-flex cursor-pointer items-center gap-1 hover:text-slate-800">
                  Student <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3.5 py-2.5">
                <button type="button" onClick={() => toggleSort("instructor")} className="inline-flex cursor-pointer items-center gap-1 hover:text-slate-800">
                  Instructor <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3.5 py-2.5">Vehicle</th>
              <th className="px-3.5 py-2.5">
                <button type="button" onClick={() => toggleSort("startTime")} className="inline-flex cursor-pointer items-center gap-1 hover:text-slate-800">
                  Date &amp; Time <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3.5 py-2.5">Course</th>
              <th className="px-3.5 py-2.5">
                <button type="button" onClick={() => toggleSort("status")} className="inline-flex cursor-pointer items-center gap-1 hover:text-slate-800">
                  Status <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3.5 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3.5 py-8 text-center text-slate-500">
                  No lessons match your current search and filters.
                </td>
              </tr>
            ) : (
              filtered.map((lesson) => (
                <tr key={lesson.id} className="transition-colors hover:bg-slate-50/80">
                  <td className="px-3.5 py-2.5 font-semibold text-slate-900">{lesson.student}</td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 text-slate-700">{lesson.instructor}</td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-[11px] text-slate-600">{lesson.vehicle}</td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 text-slate-700">
                    <span className="font-medium">{formatTime12h(lesson.startTime)}</span>
                    <span className="ml-1.5 text-[11px] text-slate-400">
                      {lesson.date === today ? "Today" : lesson.date === tomorrow ? "Tomorrow" : lesson.date}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 text-slate-600">{lesson.course}</td>
                  <td className="whitespace-nowrap px-3.5 py-2.5">
                    <div className="flex items-center gap-1.5">
                      <StatusPill label={lesson.status} />
                      <select
                        aria-label={`Change status for ${lesson.student}`}
                        value={lesson.status}
                        onChange={(e) =>
                          updateLesson(lesson.id, { status: e.target.value as LessonStatus })
                        }
                        className="cursor-pointer rounded border border-slate-200 bg-white px-1 py-0.5 text-[10px] text-slate-600 outline-none hover:border-indigo-400"
                      >
                        <option value="Scheduled">Scheduled</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Completed">Completed</option>
                        <option value="Cancelled">Cancelled</option>
                      </select>
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setViewingLesson(lesson)}
                        title="View details"
                        aria-label={`View lesson for ${lesson.student}`}
                        className="cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-700"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingLesson(lesson)}
                        title="Edit / reschedule"
                        aria-label={`Edit lesson for ${lesson.student}`}
                        className="cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={lesson.status === "Cancelled"}
                        onClick={() => setCancelTarget(lesson.id)}
                        title="Cancel lesson"
                        aria-label={`Cancel lesson for ${lesson.student}`}
                        className="cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel this lesson?"
        description={
          cancelLessonObj
            ? `Cancel ${cancelLessonObj.student}'s lesson on ${cancelLessonObj.date} at ${formatTime12h(cancelLessonObj.startTime)}?`
            : ""
        }
        confirmLabel="Cancel Lesson"
        onCancel={() => setCancelTarget(null)}
        onConfirm={() => {
          if (cancelTarget) cancelLesson(cancelTarget);
          setCancelTarget(null);
        }}
      />
    </section>
  );
}
