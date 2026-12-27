"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BackendSkillStatus,
  StudentProgressSummaryApi,
  StudentReadApi,
} from "@/types/api";
import { progressService } from "@/services/progress.service";
import { studentService } from "@/services/student.service";

const POLL_INTERVAL_MS = 60_000;

export default function InstructorStudentsPage() {
  const [students, setStudents] = useState<StudentReadApi[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [summary, setSummary] = useState<StudentProgressSummaryApi | null>(null);
  const [loading, setLoading] = useState(true);
  const [progressLoading, setProgressLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [area, setArea] = useState("parking");
  const [score, setScore] = useState(50);
  const [status, setStatus] = useState<BackendSkillStatus>("practicing");
  const [remarks, setRemarks] = useState("");

  const selectedStudent = useMemo(
    () => students.find((student) => student.id === selectedStudentId) ?? null,
    [students, selectedStudentId],
  );

  const refreshStudents = useCallback(async () => {
    try {
      const response = await studentService.list({ page_size: 200 });
      setStudents(response.items);
      setSelectedStudentId((currentId) =>
        response.items.some((student) => student.id === currentId)
          ? currentId
          : (response.items[0]?.id ?? ""),
      );
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load assigned students.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshStudents();
    const interval = window.setInterval(() => void refreshStudents(), POLL_INTERVAL_MS);
    const handleFocus = () => void refreshStudents();
    window.addEventListener("focus", handleFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
    };
  }, [refreshStudents]);

  const refreshProgress = useCallback(async () => {
    if (!selectedStudentId) {
      setSummary(null);
      return;
    }
    setProgressLoading(true);
    try {
      setSummary(await progressService.getStudentSummary(selectedStudentId));
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load training progress.");
    } finally {
      setProgressLoading(false);
    }
  }, [selectedStudentId]);

  useEffect(() => {
    void refreshProgress();
    const interval = window.setInterval(() => void refreshProgress(), POLL_INTERVAL_MS);
    const handleFocus = () => void refreshProgress();
    window.addEventListener("focus", handleFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
    };
  }, [refreshProgress]);

  async function saveEvaluation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedStudent) return;
    setSaving(true);
    setError("");
    try {
      await progressService.createEvaluation({
        student_id: selectedStudent.id,
        enrollment_id: selectedStudent.enrollment_id,
        skill_area: area,
        score,
        status,
        instructor_remarks: remarks,
      });
      setRemarks("");
      await refreshProgress();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save training evaluation.");
    } finally {
      setSaving(false);
    }
  }

  const progressPercent = summary?.completion_percentage ?? 0;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-gray-900">My Students</h1>
        <p className="mt-1 text-sm text-gray-600">
          Assigned students and live training progress from the school backend.
        </p>
      </header>

      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <section className="rounded-xl border bg-white p-5 shadow-sm">
        <label htmlFor="student-select" className="mb-2 block text-sm font-medium text-gray-700">
          Assigned student
        </label>
        <select
          id="student-select"
          value={selectedStudentId}
          onChange={(event) => setSelectedStudentId(event.target.value)}
          disabled={loading || students.length === 0}
          className="w-full rounded-lg border border-gray-300 px-3 py-2"
        >
          {students.length === 0 && <option value="">No assigned students</option>}
          {students.map((student) => (
            <option key={student.id} value={student.id}>
              {student.full_name} · {student.admission_number}
            </option>
          ))}
        </select>
        {loading && <p className="mt-2 text-sm text-gray-500">Loading assigned students…</p>}
      </section>

      {selectedStudent && (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border bg-white p-4 shadow-sm">
              <p className="text-sm text-gray-500">Course progress</p>
              <p className="mt-1 text-2xl font-bold text-gray-900">{progressPercent}%</p>
            </div>
            <div className="rounded-xl border bg-white p-4 shadow-sm">
              <p className="text-sm text-gray-500">Completed sessions</p>
              <p className="mt-1 text-2xl font-bold text-gray-900">
                {summary?.completed_lessons ?? 0}
              </p>
            </div>
            <div className="rounded-xl border bg-white p-4 shadow-sm">
              <p className="text-sm text-gray-500">Total sessions</p>
              <p className="mt-1 text-2xl font-bold text-gray-900">
                {summary?.total_enrolled_lessons ?? 0}
              </p>
            </div>
            <div className="rounded-xl border bg-white p-4 shadow-sm">
              <p className="text-sm text-gray-500">Evaluations</p>
              <p className="mt-1 text-2xl font-bold text-gray-900">
                {summary?.total_evaluations ?? 0}
              </p>
            </div>
          </section>

          <section className="rounded-xl border bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold text-gray-900">Training evaluations</h2>
              {progressLoading && <span className="text-sm text-gray-500">Refreshing…</span>}
            </div>
            {summary?.evaluations.length ? (
              <ul className="divide-y">
                {summary.evaluations.map((evaluation) => (
                  <li key={evaluation.id} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium capitalize text-gray-900">
                        {evaluation.skill_area.replace(/_/g, " ")}
                      </span>
                      <span className="text-sm text-gray-600">
                        {evaluation.score}/100 · {evaluation.status.replace(/_/g, " ")}
                      </span>
                    </div>
                    {evaluation.instructor_remarks && (
                      <p className="mt-1 text-sm text-gray-600">{evaluation.instructor_remarks}</p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-gray-500">No evaluations recorded yet.</p>
            )}
          </section>

          <form onSubmit={saveEvaluation} className="space-y-4 rounded-xl border bg-white p-5 shadow-sm">
            <h2 className="font-semibold text-gray-900">Record training progress</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="text-sm font-medium text-gray-700">
                Skill area
                <input
                  value={area}
                  onChange={(event) => setArea(event.target.value)}
                  required
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                />
              </label>
              <label className="text-sm font-medium text-gray-700">
                Score (0–100)
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={score}
                  onChange={(event) => setScore(Number(event.target.value))}
                  required
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                />
              </label>
              <label className="text-sm font-medium text-gray-700">
                Status
                <select
                  value={status}
                  onChange={(event) => setStatus(event.target.value as BackendSkillStatus)}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                >
                  <option value="not_started">Not started</option>
                  <option value="practicing">Practicing</option>
                  <option value="competent">Competent</option>
                  <option value="mastered">Mastered</option>
                </select>
              </label>
            </div>
            <label className="block text-sm font-medium text-gray-700">
              Instructor feedback
              <textarea
                value={remarks}
                onChange={(event) => setRemarks(event.target.value)}
                rows={3}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {saving ? "Saving…" : "Save evaluation"}
            </button>
          </form>
        </>
      )}

      {!loading && students.length === 0 && (
        <section className="rounded-xl border border-dashed p-8 text-center text-gray-600">
          No students are currently assigned to your instructor account.
        </section>
      )}
    </div>
  );
}
