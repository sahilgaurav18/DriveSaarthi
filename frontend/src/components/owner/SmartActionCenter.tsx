"use client";

import React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Calendar,
  Check,
  CreditCard,
  FileBadge,
  MessageSquare,
  Wrench,
} from "lucide-react";
import { ActionCenterItem } from "@/types/owner";
import { useOwnerStore } from "./OwnerStoreProvider";
import { StatusPill } from "./StatusPill";

const ICONS = {
  payment: { Icon: CreditCard, cls: "bg-indigo-50 text-indigo-600" },
  lesson: { Icon: Calendar, cls: "bg-blue-50 text-blue-600" },
  maintenance: { Icon: Wrench, cls: "bg-amber-50 text-amber-600" },
  followup: { Icon: MessageSquare, cls: "bg-teal-50 text-teal-600" },
  licence: { Icon: FileBadge, cls: "bg-rose-50 text-rose-600" },
};

export function SmartActionCenter() {
  const router = useRouter();
  const {
    actions,
    resolvedActionIds,
    toggleActionResolved,
    openQuickAction,
    lessons,
    setViewingLesson,
  } = useOwnerStore();

  const openCount = actions.filter((a) => !resolvedActionIds.includes(a.id)).length;

  const handleAction = (item: ActionCenterItem) => {
    if (item.quickAction) {
      openQuickAction(item.quickAction, item.prefillStudentId);
    } else if (item.lessonId) {
      const target = lessons.find((l) => l.id === item.lessonId);
      if (target) setViewingLesson(target);
      else router.push("/owner/bookings");
    } else if (item.href) {
      router.push(item.href);
    }
  };

  return (
    <section className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Smart Action Center</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Live alerts for dues, fleet, licences &amp; follow-ups
          </p>
        </div>
        <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 ring-1 ring-indigo-100">
          {openCount} open
        </span>
      </div>

      {actions.length === 0 ? (
        <div className="mt-6 rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
          All caught up — no pending alerts.
        </div>
      ) : (
        <ul className="mt-3.5 space-y-2.5">
          {actions.slice(0, 5).map((item) => {
            const isDone = resolvedActionIds.includes(item.id);
            const { Icon, cls } = ICONS[item.category];
            return (
              <li
                key={item.id}
                className={`rounded-lg border p-3 transition-colors ${
                  isDone
                    ? "border-slate-100 bg-slate-50/70 opacity-65"
                    : "border-slate-200 bg-white hover:border-indigo-200"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${cls}`}>
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p
                        className={`truncate text-xs font-semibold ${
                          isDone ? "line-through text-slate-500" : "text-slate-900"
                        }`}
                      >
                        {item.title}
                      </p>
                      <StatusPill label={isDone ? "Completed" : item.priority} />
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">{item.meta}</p>
                  </div>
                </div>

                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleAction(item)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-indigo-700"
                  >
                    <span>{item.ctaLabel}</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleActionResolved(item.id)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                  >
                    <Check className="h-3 w-3" />
                    <span>{isDone ? "Reopen" : "Done"}</span>
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
