"use client";

import React, { useMemo, useState } from "react";
import { CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import { useOwnerStore } from "@/components/owner/OwnerStoreProvider";
import { StatusPill } from "@/components/owner/StatusPill";
import { getMockSession } from "@/services/auth.service";
import { PRACTICE_QUESTIONS } from "@/services/owner-mock.service";

type QuizCategory = "All" | "Traffic Signs" | "Road Rules" | "Driving Safety";

export default function StudentPracticeTestsPage() {
  const { students, testAttempts, recordTestAttempt } = useOwnerStore();
  const session = typeof window !== "undefined" ? getMockSession() : null;
  const me = useMemo(
    () =>
      students.find((s) => s.email.toLowerCase() === (session?.email ?? "").toLowerCase()) ??
      students[0],
    [students, session]
  );

  const [category, setCategory] = useState<QuizCategory>("All");
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);

  const questions = useMemo(
    () =>
      category === "All"
        ? PRACTICE_QUESTIONS
        : PRACTICE_QUESTIONS.filter((q) => q.category === category),
    [category]
  );

  const score = questions.reduce(
    (sum, q) => sum + (answers[q.id] === q.correctIndex ? 1 : 0),
    0
  );
  const percent = questions.length === 0 ? 0 : Math.round((score / questions.length) * 100);
  const myAttempts = testAttempts.filter((a) => a.studentId === me?.id);

  const resetQuiz = (nextCat?: QuizCategory) => {
    if (nextCat) setCategory(nextCat);
    setAnswers({});
    setSubmitted(false);
  };

  const handleSubmit = () => {
    if (submitted || !me) return;
    setSubmitted(true);
    recordTestAttempt({
      studentId: me.id,
      studentName: me.name,
      category,
      score,
      total: questions.length,
      percent,
      passed: percent >= 60,
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Practice Tests</h1>
          <p className="text-xs text-slate-500">
            Mock learner&apos;s licence MCQs with instant explanations &amp; saved attempt history.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(["All", "Traffic Signs", "Road Rules", "Driving Safety"] as QuizCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => resetQuiz(cat)}
              className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                category === cat
                  ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                  : "border-slate-200 bg-white text-slate-600"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {submitted && (
        <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-xs ${percent >= 60 ? "border-teal-200 bg-teal-50 text-teal-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
          <div>
            <p className="text-base font-bold">
              Score: {score} / {questions.length} ({percent}%) — {percent >= 60 ? "Passed!" : "Keep Practicing"}
            </p>
            <p>Review the explanations below for every question.</p>
          </div>
          <button
            type="button"
            onClick={() => resetQuiz()}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3 font-semibold text-white hover:bg-indigo-700"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Retake Test
          </button>
        </div>
      )}

      <div className="space-y-4">
        {questions.map((q, idx) => {
          const picked = answers[q.id];
          const isCorrect = picked === q.correctIndex;
          return (
            <article key={q.id} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                  Q{idx + 1} • {q.category}
                </span>
                {submitted && (
                  isCorrect ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-teal-700"><CheckCircle2 className="h-4 w-4" /> Correct</span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-600"><XCircle className="h-4 w-4" /> Incorrect</span>
                  )
                )}
              </div>
              <h2 className="mt-2 text-sm font-bold text-slate-900">{q.question}</h2>

              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {q.options.map((opt, oi) => {
                  const selected = picked === oi;
                  const showRight = submitted && oi === q.correctIndex;
                  const showWrong = submitted && selected && oi !== q.correctIndex;
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={submitted}
                      onClick={() => setAnswers((p) => ({ ...p, [q.id]: oi }))}
                      className={`cursor-pointer rounded-lg border px-3 py-2.5 text-left text-xs transition-colors ${
                        showRight
                          ? "border-teal-500 bg-teal-50 font-semibold text-teal-900"
                          : showWrong
                          ? "border-rose-400 bg-rose-50 font-semibold text-rose-800"
                          : selected
                          ? "border-indigo-500 bg-indigo-50 font-semibold text-indigo-900"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              {submitted && (
                <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  <strong className="text-slate-800">Explanation:</strong> {q.explanation}
                </p>
              )}
            </article>
          );
        })}
      </div>

      {!submitted && (
        <div className="flex justify-end">
          <button
            type="button"
            disabled={Object.keys(answers).length < questions.length}
            onClick={handleSubmit}
            className="h-10 cursor-pointer rounded-lg bg-slate-900 px-5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-45"
          >
            Submit Test ({Object.keys(answers).length}/{questions.length} answered)
          </button>
        </div>
      )}

      {/* Attempt History */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-bold text-slate-900">Attempt History ({myAttempts.length})</h2>
        <ul className="mt-3 divide-y divide-slate-100 text-xs">
          {myAttempts.length === 0 ? (
            <li className="py-5 text-center text-slate-400">No attempts yet. Complete the quiz above!</li>
          ) : myAttempts.map((a) => (
            <li key={a.id} className="flex items-center justify-between py-2.5">
              <div>
                <p className="font-semibold text-slate-900">{a.category} — {a.score}/{a.total} ({a.percent}%)</p>
                <p className="text-[11px] text-slate-400">{a.takenAt}</p>
              </div>
              <StatusPill label={a.passed ? "Approved" : "Pending"} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

