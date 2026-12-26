"use client";

import React from "react";
import { BarChart3, LineChart as LineChartIcon, PieChart as PieChartIcon } from "lucide-react";

export type ChartViewType = "bar" | "line" | "pie";

interface ReportChartCardProps {
  title: string;
  subtitle?: string;
  availableTypes?: ChartViewType[];
  activeType?: ChartViewType;
  onChangeType?: (type: ChartViewType) => void;
  legend?: Array<{ label: string; color: string }>;
  children: React.ReactNode;
}

const CHART_TYPE_META: Record<
  ChartViewType,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  bar: { label: "Bar", icon: BarChart3 },
  line: { label: "Line", icon: LineChartIcon },
  pie: { label: "Donut", icon: PieChartIcon },
};

export const REPORT_TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: "#FFFFFF",
  border: "1px solid #E2E8F0",
  borderRadius: "10px",
  padding: "10px 12px",
  fontSize: "12px",
  color: "#101D32",
  boxShadow: "0 12px 28px -12px rgba(16, 29, 50, 0.18)",
};

export function ReportChartCard({
  title,
  subtitle,
  availableTypes,
  activeType,
  onChangeType,
  legend,
  children,
}: ReportChartCardProps) {
  const showSwitcher =
    availableTypes && availableTypes.length > 1 && activeType && onChangeType;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(16,29,50,0.04)] print:border-slate-300 print:shadow-none">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[18px] font-semibold tracking-tight text-[#101D32]">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-0.5 text-[13px] text-slate-500">{subtitle}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 print:hidden">
          {legend && legend.length > 0 && (
            <div className="flex flex-wrap items-center gap-3.5 text-[12px] text-slate-600">
              {legend.map((item) => (
                <span key={item.label} className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="font-medium">{item.label}</span>
                </span>
              ))}
            </div>
          )}

          {showSwitcher && (
            <div
              role="group"
              aria-label="Chart visualization type"
              className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5"
            >
              {availableTypes.map((type) => {
                const meta = CHART_TYPE_META[type];
                const Icon = meta.icon;
                const active = activeType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => onChangeType(type)}
                    aria-pressed={active}
                    className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium transition-colors ${
                      active
                        ? "bg-white text-[#101D32] shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{meta.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="mt-5 w-full">{children}</div>
    </section>
  );
}

