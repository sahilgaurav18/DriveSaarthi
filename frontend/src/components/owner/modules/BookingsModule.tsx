"use client";

import React, { useMemo, useState } from "react";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  List,
  Plus,
} from "lucide-react";
import {
  addDaysISO,
  formatDateShort,
  formatTime12h,
  getTodayISO,
} from "@/services/owner-mock.service";
import { LessonScheduleTable } from "../LessonScheduleTable";
import { useOwnerStore } from "../OwnerStoreProvider";
import { StatusPill } from "../StatusPill";

function getWeekDates(anchorISO: string): string[] {
  const d = new Date(`${anchorISO}T00:00:00`);
  const day = d.getDay(); // 0=Sun
  const diffToMon = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMon);
  return Array.from({ length: 7 }).map((_, i) => {
    const cur = new Date(d);
    cur.setDate(d.getDate() + i);
    const y = cur.getFullYear();
    const m = String(cur.getMonth() + 1).padStart(2, "0");
    const dd = String(cur.getDate()).padStart(2, "0");
    return `${y}-${m}-${dd}`;
  });
}

function getMonthCells(anchorISO: string): Array<{ date: string; inMonth: boolean }> {
  const d = new Date(`${anchorISO}T00:00:00`);
  const year = d.getFullYear();
  const month = d.getMonth();
  const first = new Date(year, month, 1);
  const startOffset = (first.getDay() + 6) % 7; // Mon=0
  const start = new Date(year, month, 1 - startOffset);
  return Array.from({ length: 35 }).map((_, i) => {
    const cur = new Date(start);
    cur.setDate(start.getDate() + i);
    const y = cur.getFullYear();
    const m = String(cur.getMonth() + 1).padStart(2, "0");
    const dd = String(cur.getDate()).padStart(2, "0");
    return { date: `${y}-${m}-${dd}`, inMonth: cur.getMonth() === month };
  });
}

export function BookingsModule() {
  const { lessons, instructors, vehicles, openQuickAction, setViewingLesson } = useOwnerStore();

  const [mode, setMode] = useState<"calendar" | "table">("calendar");
  const [granularity, setGranularity] = useState<"day" | "week" | "month">("week");
  const [anchorDate, setAnchorDate] = useState(getTodayISO());

  const today = getTodayISO();

  const availableInstructors = instructors.filter(
    (i) => i.status === "On Shift" || i.status === "Available"
  );
  const availableVehicles = vehicles.filter((v) => v.status === "Available");

  const weekDates = useMemo(() => getWeekDates(anchorDate), [anchorDate]);
  const monthCells = useMemo(() => getMonthCells(anchorDate), [anchorDate]);

  const dayLessons = useMemo(
    () =>
      lessons
        .filter((l) => l.date === anchorDate)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [lessons, anchorDate]
  );

  const shiftAnchor = (dir: -1 | 1) => {
    if (granularity === "day") setAnchorDate((p) => addDaysISO(p, dir));
    else if (granularity === "week") setAnchorDate((p) => addDaysISO(p, dir * 7));
    else {
      const d = new Date(`${anchorDate}T00:00:00`);
      d.setMonth(d.getMonth() + dir);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const dd = String(Math.min(d.getDate(), 28)).padStart(2, "0");
      setAnchorDate(`${y}-${m}-${dd}`);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-slate-900">Lessons &amp; Schedule</h1>
          <p className="text-xs text-slate-500">
            Daily, weekly &amp; monthly calendar with automatic overlap conflict prevention
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setMode("calendar")}
              className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-2.5 text-xs font-semibold ${
                mode === "calendar" ? "bg-slate-900 text-white" : "text-slate-600"
              }`}
            >
              <Calendar className="h-3.5 w-3.5" /> Calendar
            </button>
            <button
              type="button"
              onClick={() => setMode("table")}
              className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-2.5 text-xs font-semibold ${
                mode === "table" ? "bg-slate-900 text-white" : "text-slate-600"
              }`}
            >
              <List className="h-3.5 w-3.5" /> Table
            </button>
          </div>
          <button
            type="button"
            onClick={() => openQuickAction("schedule-lesson")}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" /> Schedule Lesson
          </button>
        </div>
      </div>

      {/* Live availability strip */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
          <p className="font-semibold text-slate-800">
            Available Instructors ({availableInstructors.length}/{instructors.length})
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {instructors.map((i) => {
              const ok = i.status === "On Shift" || i.status === "Available";
              return (
                <span
                  key={i.id}
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    ok ? "bg-teal-50 text-teal-700" : "bg-slate-100 text-slate-500 line-through"
                  }`}
                >
                  {i.name}
                </span>
              );
            })}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
          <p className="font-semibold text-slate-800">
            Available Vehicles ({availableVehicles.length}/{vehicles.length})
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {vehicles.map((v) => (
              <span
                key={v.id}
                className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                  v.status === "Available"
                    ? "bg-teal-50 text-teal-700"
                    : v.status === "In Lesson"
                    ? "bg-indigo-50 text-indigo-700"
                    : "bg-amber-50 text-amber-700"
                }`}
              >
                {v.reg}
              </span>
            ))}
          </div>
        </div>
      </div>

      {mode === "calendar" ? (
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => shiftAnchor(-1)} aria-label="Previous" className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-50"><ChevronLeft className="h-4 w-4" /></button>
              <button type="button" onClick={() => setAnchorDate(today)} className="h-8 cursor-pointer rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50">Today</button>
              <button type="button" onClick={() => shiftAnchor(1)} aria-label="Next" className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-50"><ChevronRight className="h-4 w-4" /></button>
              <span className="ml-2 text-sm font-bold text-slate-900">
                {granularity === "month"
                  ? new Date(`${anchorDate}T00:00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" })
                  : formatDateShort(anchorDate)}
              </span>
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              {(["day", "week", "month"] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGranularity(g)}
                  className={`cursor-pointer rounded-md px-3 py-1 text-xs font-semibold capitalize ${
                    granularity === g ? "bg-white text-indigo-700 shadow-xs" : "text-slate-600"
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          {granularity === "day" && (
            <div className="mt-4 space-y-2.5">
              {dayLessons.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500">
                  No lessons scheduled on {formatDateShort(anchorDate)}.
                </p>
              ) : dayLessons.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setViewingLesson(l)}
                  className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3.5 text-left text-xs transition-colors hover:border-indigo-300 hover:bg-indigo-50/30"
                >
                  <div className="flex items-center gap-3">
                    <span className="rounded-lg bg-indigo-50 px-2.5 py-1.5 font-mono text-xs font-bold text-indigo-700">
                      {formatTime12h(l.startTime)}
                    </span>
                    <div>
                      <p className="font-bold text-slate-900">{l.student} <span className="font-normal text-slate-500">({l.course} • {l.durationMin}m)</span></p>
                      <p className="text-[11px] text-slate-500">{l.instructor} • {l.vehicle} • {l.pickup}</p>
                    </div>
                  </div>
                  <StatusPill label={l.status} />
                </button>
              ))}
            </div>
          )}

          {granularity === "week" && (
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-7">
              {weekDates.map((dISO) => {
                const items = lessons
                  .filter((l) => l.date === dISO)
                  .sort((a, b) => a.startTime.localeCompare(b.startTime));
                const dObj = new Date(`${dISO}T00:00:00`);
                const isToday = dISO === today;
                return (
                  <div
                    key={dISO}
                    className={`min-h-[180px] rounded-xl border p-2.5 ${
                      isToday ? "border-indigo-300 bg-indigo-50/30" : "border-slate-200 bg-slate-50/40"
                    }`}
                  >
                    <p className={`text-[11px] font-bold ${isToday ? "text-indigo-700" : "text-slate-700"}`}>
                      {dObj.toLocaleDateString("en-IN", { weekday: "short", day: "2-digit" })}
                    </p>
                    <div className="mt-2 space-y-1.5">
                      {items.length === 0 ? (
                        <p className="text-[10px] text-slate-400">Free</p>
                      ) : items.map((l) => (
                        <button
                          key={l.id}
                          type="button"
                          onClick={() => setViewingLesson(l)}
                          className={`w-full cursor-pointer rounded-lg border p-1.5 text-left text-[10px] transition-colors ${
                            l.status === "Cancelled"
                              ? "border-rose-200 bg-rose-50/70 text-rose-700 line-through"
                              : l.status === "Completed"
                              ? "border-teal-200 bg-teal-50/70 text-teal-900"
                              : "border-indigo-200 bg-white text-slate-800 hover:border-indigo-400"
                          }`}
                        >
                          <p className="font-mono font-bold">{formatTime12h(l.startTime)}</p>
                          <p className="truncate font-semibold">{l.student}</p>
                          <p className="truncate text-slate-500">{l.vehicle}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {granularity === "month" && (
            <div className="mt-4 overflow-x-auto">
              <div className="grid min-w-[640px] grid-cols-7 gap-1.5">
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((w) => (
                  <p key={w} className="pb-1 text-center text-[10px] font-bold uppercase text-slate-400">{w}</p>
                ))}
                {monthCells.map((cell) => {
                  const items = lessons.filter((l) => l.date === cell.date && l.status !== "Cancelled");
                  const isToday = cell.date === today;
                  return (
                    <button
                      key={cell.date}
                      type="button"
                      onClick={() => {
                        setAnchorDate(cell.date);
                        setGranularity("day");
                      }}
                      className={`min-h-[76px] cursor-pointer rounded-lg border p-1.5 text-left transition-colors hover:border-indigo-300 ${
                        isToday
                          ? "border-indigo-400 bg-indigo-50/50"
                          : cell.inMonth
                          ? "border-slate-200 bg-white"
                          : "border-slate-100 bg-slate-50/50 opacity-50"
                      }`}
                    >
                      <p className={`text-[11px] font-semibold ${isToday ? "text-indigo-700" : "text-slate-700"}`}>
                        {Number(cell.date.slice(8))}
                      </p>
                      {items.length > 0 && (
                        <p className="mt-1 inline-flex rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-indigo-800">
                          {items.length} lesson{items.length === 1 ? "" : "s"}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      ) : (
        <LessonScheduleTable />
      )}
    </div>
  );
}

