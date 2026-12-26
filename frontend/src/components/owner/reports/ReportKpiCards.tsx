"use client";

import React from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";

export interface ReportKpiItem {
  label: string;
  value: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: "navy" | "indigo" | "teal" | "amber" | "rose";
  /** Percentage delta computed strictly from real comparison data (omit if unavailable). */
  deltaPercent?: number | null;
  deltaLabel?: string;
}

const TONE_MAP: Record<NonNullable<ReportKpiItem["tone"]>, { iconBg: string; iconText: string }> = {
  navy: { iconBg: "bg-slate-100", iconText: "text-[#101D32]" },
  indigo: { iconBg: "bg-indigo-50", iconText: "text-indigo-700" },
  teal: { iconBg: "bg-teal-50", iconText: "text-teal-700" },
  amber: { iconBg: "bg-amber-50", iconText: "text-amber-700" },
  rose: { iconBg: "bg-rose-50", iconText: "text-rose-600" },
};

export function ReportKpiCards({ items }: { items: ReportKpiItem[] }) {
  return (
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item) => {
        const Icon = item.icon;
        const tone = TONE_MAP[item.tone ?? "indigo"];
        const hasDelta =
          typeof item.deltaPercent === "number" && Number.isFinite(item.deltaPercent);
        const isUp = hasDelta && (item.deltaPercent as number) >= 0;

        return (
          <div
            key={item.label}
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(16,29,50,0.04)] transition-colors hover:border-slate-300"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[13px] font-medium text-slate-500">
                  {item.label}
                </p>
                <p className="mt-1.5 text-[24px] font-bold leading-none tracking-tight text-[#101D32] tabular-nums">
                  {item.value}
                </p>
              </div>
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tone.iconBg} ${tone.iconText}`}
              >
                <Icon className="h-[18px] w-[18px]" />
              </span>
            </div>

            {(hasDelta || item.hint) && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[12px]">
                {hasDelta && (
                  <span
                    className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                      isUp
                        ? "bg-teal-50 text-teal-700"
                        : "bg-rose-50 text-rose-600"
                    }`}
                  >
                    {isUp ? (
                      <ArrowUpRight className="h-3 w-3" />
                    ) : (
                      <ArrowDownRight className="h-3 w-3" />
                    )}
                    {Math.abs(item.deltaPercent as number).toFixed(1)}%
                  </span>
                )}
                <span className="truncate text-slate-500">
                  {hasDelta && item.deltaLabel ? item.deltaLabel : item.hint}
                </span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

