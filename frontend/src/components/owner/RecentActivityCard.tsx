"use client";

import React from "react";
import {
  BookOpen,
  Calendar,
  Car,
  CreditCard,
  FileBadge,
  MessageSquare,
  Settings,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { ActivityRecord } from "@/types/owner";
import { useOwnerStore } from "./OwnerStoreProvider";

const ACTIVITY_META: Record<
  ActivityRecord["kind"],
  { Icon: React.ComponentType<{ className?: string }>; cls: string }
> = {
  student: { Icon: UserPlus, cls: "bg-[#3978E8]/10 text-[#3978E8]" },
  payment: { Icon: CreditCard, cls: "bg-[#17AFA0]/12 text-[#0F766E]" },
  lesson: { Icon: Calendar, cls: "bg-[#172B4D]/8 text-[#172B4D]" },
  fleet: { Icon: Car, cls: "bg-amber-50 text-amber-600" },
  instructor: { Icon: UserCheck, cls: "bg-[#F5F7FB] text-[#172B4D]" },
  inquiry: { Icon: MessageSquare, cls: "bg-cyan-50 text-cyan-700" },
  licence: { Icon: FileBadge, cls: "bg-rose-50 text-rose-600" },
  course: { Icon: BookOpen, cls: "bg-indigo-50 text-indigo-700" },
  settings: { Icon: Settings, cls: "bg-[#F5F7FB] text-[#64748B]" },
};

export const RecentActivityCard = React.memo(function RecentActivityCard() {
  const { activities } = useOwnerStore();

  return (
    <section className="flex h-full flex-col rounded-2xl border border-[#E8EDF4] bg-white p-5 shadow-[0_1px_3px_rgba(23,43,77,0.04)] transition-shadow duration-200 hover:shadow-[0_8px_24px_-12px_rgba(23,43,77,0.12)]">
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-sm font-semibold text-[#172B4D]">Recent Activity</h2>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Updates across your school modules
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#17AFA0]/10 px-2.5 py-0.5 text-[10px] font-semibold text-[#0F766E]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#17AFA0]" /> Live
        </span>
      </div>

      {activities.length === 0 ? (
        <div className="mt-5 flex flex-1 items-center justify-center rounded-xl border border-dashed border-[#E8EDF4] bg-[#F5F7FB]/70 p-6 text-center text-xs text-[#64748B]">
          No recent activity recorded yet.
        </div>
      ) : (
        <ul className="mt-4 space-y-3">
          {activities.slice(0, 7).map((ev) => {
            const { Icon, cls } = ACTIVITY_META[ev.kind] ?? ACTIVITY_META.settings;
            return (
              <li
                key={ev.id}
                className="flex items-start gap-2.5 rounded-lg p-1.5 -mx-1.5 transition-colors duration-150 hover:bg-[#F5F7FB]/70"
              >
                <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${cls}`}>
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-[#172B4D]">{ev.title}</p>
                  <p className="truncate text-[11px] text-[#64748B]">{ev.detail}</p>
                </div>
                <span className="shrink-0 text-[10px] text-[#64748B]">{ev.timestamp}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
});
