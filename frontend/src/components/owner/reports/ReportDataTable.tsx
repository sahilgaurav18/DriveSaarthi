"use client";

import React from "react";
import { FileSpreadsheet } from "lucide-react";

export interface ReportTableColumn {
  label: string;
  align?: "left" | "right" | "center";
  minWidth?: string;
}

interface ReportDataTableProps {
  title?: string;
  columns: ReportTableColumn[];
  rows: Array<Array<string | number>>;
  footerRow?: Array<string | number>;
  emptyMessage?: string;
}

export function ReportDataTable({
  title,
  columns,
  rows,
  footerRow,
  emptyMessage = "No records match the selected date filter.",
}: ReportDataTableProps) {
  const alignClass = (align?: "left" | "right" | "center") =>
    align === "right"
      ? "text-right tabular-nums"
      : align === "center"
      ? "text-center"
      : "text-left";

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(16,29,50,0.04)] print:border-slate-300 print:shadow-none">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="h-4 w-4 text-slate-400" />
          <h3 className="text-[14px] font-semibold text-[#101D32]">
            {title ?? "Report Details"}
          </h3>
        </div>
        <span className="text-[12px] font-medium text-slate-500 tabular-nums">
          {rows.length} {rows.length === 1 ? "record" : "records"}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[600px] border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/90 text-[12px] font-semibold uppercase tracking-wide text-slate-500">
              {columns.map((col) => (
                <th
                  key={col.label}
                  className={`whitespace-nowrap px-4 py-3 ${alignClass(col.align)}`}
                  style={col.minWidth ? { minWidth: col.minWidth } : undefined}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-12 text-center text-[13px] text-slate-400"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              rows.map((row, rIdx) => (
                <tr
                  key={rIdx}
                  className="transition-colors hover:bg-slate-50/80"
                >
                  {row.map((cell, cIdx) => {
                    const col = columns[cIdx];
                    const isFirst = cIdx === 0;
                    const isNumeric = col?.align === "right";
                    return (
                      <td
                        key={cIdx}
                        className={`whitespace-nowrap px-4 py-3 ${alignClass(col?.align)} ${
                          isFirst
                            ? "font-semibold text-[#101D32]"
                            : isNumeric
                            ? "font-medium text-slate-800"
                            : "text-slate-600"
                        }`}
                      >
                        {String(cell)}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>

          {footerRow && rows.length > 0 && (
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50/70 text-[13px] font-semibold text-[#101D32]">
                {footerRow.map((cell, cIdx) => (
                  <td
                    key={cIdx}
                    className={`whitespace-nowrap px-4 py-3 ${alignClass(columns[cIdx]?.align)}`}
                  >
                    {String(cell)}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </section>
  );
}

