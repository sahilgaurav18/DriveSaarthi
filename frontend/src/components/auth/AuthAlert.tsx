import React from "react";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";

interface AuthAlertProps {
  tone: "error" | "success" | "info";
  children: React.ReactNode;
}

const STYLES = {
  error: {
    box: "border-rose-200 bg-rose-50 text-rose-700",
    Icon: AlertCircle,
  },
  success: {
    box: "border-[#176B87]/25 bg-[#176B87]/5 text-[#101D32]",
    Icon: CheckCircle2,
  },
  info: {
    box: "border-slate-200 bg-[#F5F7FA] text-slate-700",
    Icon: Info,
  },
};

export function AuthAlert({ tone, children }: AuthAlertProps) {
  const { box, Icon } = STYLES[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs font-medium ${box}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
      <div className="min-w-0 leading-relaxed">{children}</div>
    </div>
  );
}
