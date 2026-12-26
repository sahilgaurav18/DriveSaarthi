"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Save } from "lucide-react";
import { useOwnerStore } from "@/components/owner/OwnerStoreProvider";
import { getMockSession } from "@/services/auth.service";
import { getSkillAverage, SKILL_LABELS } from "@/services/owner-mock.service";
import { DrivingSkills } from "@/types/owner";

export default function InstructorStudentsPage() {
  const { instructors, students, updateStudentSkills } = useOwnerStore();
  const session = typeof window !== "undefined" ? getMockSession() : null;
  const me = useMemo(
    () =>
      instructors.find(
        (i) => i.email.toLowerCase() === (session?.email ?? "").toLowerCase()
      ) ?? instructors[0],
    [instructors, session]
  );

  const myStudents = useMemo(
    () => students.filter((s) => s.instructorId === me?.id),
    [students, me]
  );
  const [selectedId, setSelectedId] = useState(myStudents[0]?.id ?? "");
  const activeStudent = myStudents.find((s) => s.id === selectedId) ?? myStudents[0];

  const [draft, setDraft] = useState<DrivingSkills>(
    activeStudent?.skills ?? {
      steering: 0,
      clutchControl: 0,
      gearShifting: 0,
      parking: 0,
      reversing: 0,
      hillStarts: 0,
      trafficAwareness: 0,
      roadSafety: 0,
    }
  );
  const [note, setNote] = useState(activeStudent?.notes ?? "");

  useEffect(() => {
    if (activeStudent) {
      setDraft(activeStudent.skills);
      setNote(activeStudent.notes ?? "");
    }
  }, [activeStudent]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold text-slate-900">My Students &amp; Driving Skills</h1>
        <p className="text-xs text-slate-500">
          You can view and update progress only for students assigned to you.
        </p>
      </div>

      {myStudents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-white py-10 text-center text-xs text-slate-400">
          No students are assigned to you right now.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <aside className="rounded-xl border border-slate-200 bg-white p-3 lg:col-span-4">
            <ul className="space-y-1">
              {myStudents.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(s.id)}
                    className={`w-full cursor-pointer rounded-lg border p-3 text-left text-xs ${
                      s.id === activeStudent?.id
                        ? "border-indigo-300 bg-indigo-50"
                        : "border-transparent hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex justify-between font-bold text-slate-900">
                      <span>{s.name}</span>
                      <span className="text-indigo-700">{getSkillAverage(s.skills)}%</span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {s.course} • {s.lessonsDone}/{s.lessonsTotal} lessons
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          </aside>

          {activeStudent && (
            <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-8">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">{activeStudent.name}</h2>
                  <p className="text-xs text-slate-500">
                    {activeStudent.course} • {activeStudent.phone}
                  </p>
                </div>
                <span className="rounded-xl bg-indigo-50 px-3 py-1.5 text-sm font-bold text-indigo-700">
                  {getSkillAverage(draft)}% avg
                </span>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {SKILL_LABELS.map(({ key, label }) => (
                  <div key={key} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="flex justify-between text-xs font-semibold">
                      <span>{label}</span>
                      <span className="text-indigo-700">{draft[key]}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={draft[key]}
                      onChange={(e) => setDraft({ ...draft, [key]: Number(e.target.value) })}
                      className="mt-2 w-full accent-indigo-600"
                    />
                  </div>
                ))}
              </div>

              <div className="mt-4">
                <label className="text-xs font-semibold text-slate-700">Instructor Notes &amp; Readiness</label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
                />
              </div>
              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={() => updateStudentSkills(activeStudent.id, draft, note)}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Save className="h-3.5 w-3.5" /> Save Progress
                </button>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

