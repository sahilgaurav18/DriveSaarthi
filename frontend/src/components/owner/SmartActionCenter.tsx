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
  payment: { Icon: CreditCard, cls: "bg-[#3978E8]/10 text-[#3978E8]" },
  lesson: { Icon: Calendar, cls: "bg-[#172B4D]/8 text-[#172B4D]" },
  maintenance: { Icon: Wrench, cls: "bg-amber-50 text-amber-600" },
  followup: { Icon: MessageSquare, cls: "bg-[#17AFA0]/12 text-[#0F766E]" },
  licence: { Icon: FileBadge, cls: "bg-rose-50 text-rose-600" },
};

export const SmartActionCenter = React.memo(function SmartActionCenter() {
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
    <section className="flex h-full flex-col rounded-2xl border border-[#E8EDF4] bg-white p-5 shadow-[0_1px_3px_rgba(23,43,77,0.04)] transition-shadow duration-200 hover:shadow-[0_8px_24px_-12px_rgba(23,43,77,0.12)]">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[#172B4D]">Alerts &amp; Reminders</h2>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Dues, fleet, licences &amp; follow-ups
          </p>
        </div>
        <span className="rounded-full bg-[#3978E8]/10 px-2.5 py-0.5 text-[10px] font-semibold text-[#3978E8] tabular-nums">
          {openCount} open
        </span>
      </div>

      {actions.length === 0 ? (
        <div className="mt-5 flex flex-1 items-center justify-center rounded-xl border border-dashed border-[#E8EDF4] bg-[#F5F7FB]/70 p-6 text-center text-xs text-[#64748B]">
          All caught up — no pending alerts.
        </div>
      ) : (
        <ul className="mt-4 space-y-2.5">
          {actions.slice(0, 5).map((item) => {
            const isDone = resolvedActionIds.includes(item.id);
            const { Icon, cls } = ICONS[item.category];
            return (
              <li
                key={item.id}
                className={`rounded-xl border p-3 transition-all duration-150 ${
                  isDone
                    ? "border-[#E8EDF4]/70 bg-[#F5F7FB]/60 opacity-65"
                    : "border-[#E8EDF4] bg-white hover:border-[#3978E8]/40 hover:bg-[#F5F7FB]/40"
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
                          isDone ? "line-through text-[#64748B]" : "text-[#172B4D]"
                        }`}
                      >
                        {item.title}
                      </p>
                      <StatusPill label={isDone ? "Completed" : item.priority} />
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">{item.meta}</p>
                  </div>
                </div>

                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleAction(item)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#172B4D] px-2.5 py-1 text-[11px] font-semibold text-white transition-all duration-150 hover:bg-[#3978E8] active:scale-[0.98]"
                  >
                    <span>{item.ctaLabel}</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleActionResolved(item.id)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#64748B] transition-colors duration-150 hover:bg-[#F5F7FB] hover:text-[#172B4D]"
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
});
