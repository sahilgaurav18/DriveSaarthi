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
  student: { Icon: UserPlus, cls: "bg-indigo-50 text-indigo-600" },
  payment: { Icon: CreditCard, cls: "bg-teal-50 text-teal-600" },
  lesson: { Icon: Calendar, cls: "bg-blue-50 text-blue-600" },
  fleet: { Icon: Car, cls: "bg-amber-50 text-amber-600" },
  instructor: { Icon: UserCheck, cls: "bg-slate-100 text-slate-700" },
  inquiry: { Icon: MessageSquare, cls: "bg-cyan-50 text-cyan-700" },
  licence: { Icon: FileBadge, cls: "bg-rose-50 text-rose-600" },
  course: { Icon: BookOpen, cls: "bg-purple-50 text-purple-600" },
  settings: { Icon: Settings, cls: "bg-slate-100 text-slate-600" },
};

export function RecentActivityCard() {
  const { activities } = useOwnerStore();

  return (
    <section className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Recent Activity</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Updates live across all 12 modules
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
          Live
        </span>
      </div>

      <ul className="mt-3.5 space-y-3">
        {activities.slice(0, 7).map((ev) => {
          const { Icon, cls } = ACTIVITY_META[ev.kind] ?? ACTIVITY_META.settings;
          return (
            <li key={ev.id} className="flex items-start gap-2.5">
              <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${cls}`}>
                <Icon className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-slate-900">{ev.title}</p>
                <p className="truncate text-[11px] text-slate-500">{ev.detail}</p>
              </div>
              <span className="shrink-0 text-[10px] text-slate-400">{ev.timestamp}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
