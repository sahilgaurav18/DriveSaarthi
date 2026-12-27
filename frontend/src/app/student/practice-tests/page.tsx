"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import { PRACTICE_QUESTIONS } from "@/services/owner-mock.service";
import { StudentCard, StudentPageHeader } from "@/components/student/StudentUi";

type QuizCategory = "All" | "Traffic Signs" | "Road Rules" | "Driving Safety";

interface LocalAttempt {
  id: string;
  category: QuizCategory;
  score: number;
  total: number;
  percent: number;
  passed: boolean;
  takenAt: string;
}

export default function StudentPracticeTestsPage() {
  const [category, setCategory] = useState<QuizCategory>("All");
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [attempts, setAttempts] = useState<LocalAttempt[]>([]);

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

  const resetQuiz = (nextCat?: QuizCategory) => {
    if (nextCat) setCategory(nextCat);
    setAnswers({});
    setSubmitted(false);
  };

  const handleSubmit = () => {
    if (submitted || questions.length === 0) return;
    setSubmitted(true);
    setAttempts((prev) => [
      {
        id: `${Date.now()}`,
        category,
        score,
        total: questions.length,
        percent,
        passed: percent >= 60,
        takenAt: new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }),
      },
      ...prev.slice(0, 9),
    ]);
  };

  return (
    <div className="space-y-6">
      <StudentPageHeader
        eyebrow="Self-Study Tool"
        title="Mock Licence Practice Tests"
        description="Practice traffic signs, road rules, and driving safety MCQs before your RTO test. Practice scores are for self-study only and do not affect official school records."
        actions={
          <Link
            href="/student/progress"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#101D32] hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Progress
          </Link>
        }
      />

      <div className="flex flex-wrap gap-2">
        {(["All", "Traffic Signs", "Road Rules", "Driving Safety"] as QuizCategory[]).map(
          (cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => resetQuiz(cat)}
              className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                category === cat
                  ? "bg-[#101D32] text-white"
                  : "border border-[#E2E8F0] bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {cat}
            </button>
          )
        )}
      </div>

      {submitted ? (
        <StudentCard className="flex flex-wrap items-center justify-between gap-4 border-l-4 border-l-[#3978E8] p-5">
          <div>
            <p className="text-base font-bold text-[#101D32]">
              You scored {score}/{questions.length} ({percent}%)
            </p>
            <p className="text-xs text-slate-500">
              {percent >= 60
                ? "Great job! You met the 60% self-study pass mark."
                : "Review the explanations below and try again."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => resetQuiz()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#101D32] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163B5E]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Retake Quiz
          </button>
        </StudentCard>
      ) : null}

      <div className="space-y-4">
        {questions.map((q, idx) => {
          const picked = answers[q.id];
          const isCorrect = picked === q.correctIndex;
          return (
            <StudentCard key={q.id} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-semibold text-[#101D32]">
                  {idx + 1}. {q.question}
                </p>
                <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-600">
                  {q.category}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {q.options.map((opt, oIdx) => {
                  const active = picked === oIdx;
                  const showGood = submitted && oIdx === q.correctIndex;
                  const showBad = submitted && active && !isCorrect;
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={submitted}
                      onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs transition ${
                        showGood
                          ? "border-emerald-300 bg-emerald-50 font-semibold text-emerald-800"
                          : showBad
                            ? "border-rose-300 bg-rose-50 text-rose-700"
                            : active
                              ? "border-[#3978E8] bg-blue-50 font-semibold text-[#101D32]"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <span>{opt}</span>
                      {showGood ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : null}
                      {showBad ? <XCircle className="h-4 w-4 text-rose-600" /> : null}
                    </button>
                  );
                })}
              </div>
              {submitted ? (
                <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  <strong>Explanation:</strong> {q.explanation}
                </p>
              ) : null}
            </StudentCard>
          );
        })}
      </div>

      {!submitted ? (
        <div className="flex justify-end">
          <button
            type="button"
            disabled={Object.keys(answers).length === 0}
            onClick={handleSubmit}
            className="cursor-pointer rounded-xl bg-[#101D32] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#163B5E] disabled:opacity-50"
          >
            Submit Practice Quiz
          </button>
        </div>
      ) : null}

      {attempts.length > 0 ? (
        <StudentCard className="p-5">
          <h2 className="text-sm font-bold text-[#101D32]">This Session&apos;s Attempts</h2>
          <div className="mt-3 space-y-2 text-xs">
            {attempts.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between rounded-lg bg-slate-50 px-3.5 py-2"
              >
                <span className="font-medium text-[#101D32]">
                  {a.category} • {a.takenAt}
                </span>
                <span className={a.passed ? "font-bold text-emerald-700" : "font-bold text-amber-700"}>
                  {a.score}/{a.total} ({a.percent}%)
                </span>
              </div>
            ))}
          </div>
        </StudentCard>
      ) : null}
    </div>
  );
}
