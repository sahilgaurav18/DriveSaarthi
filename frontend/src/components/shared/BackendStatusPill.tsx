"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Loader2, ServerOff, TriangleAlert } from "lucide-react";
import { BackendHealthStatus, checkBackendHealth } from "@/lib/api-client";

export function BackendStatusPill() {
  const [status, setStatus] = useState<BackendHealthStatus | null>(null);

  useEffect(() => {
    let active = true;
    checkBackendHealth().then((res) => {
      if (active) setStatus(res);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!status) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-medium text-slate-500">
        <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
        <span>Checking FastAPI backend connection...</span>
      </div>
    );
  }

  if (status.apiOk && status.dbOk) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-teal-200 bg-teal-50/70 px-3 py-2 text-[11px] font-medium text-teal-800">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-teal-600" />
        <span className="truncate">
          Backend connected ({status.service ?? "DriveSaarthi API"} v{status.version ?? "1.0"}) • Database ready
        </span>
      </div>
    );
  }

  if (status.apiOk && !status.dbOk) {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
        <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
        <span>
          <strong>FastAPI connected</strong> ({status.apiBaseUrl}), but{" "}
          <strong>Database/Supabase is not ready</strong>. Update{" "}
          <code>DATABASE_URL</code> and <code>SUPABASE_*</code> keys in{" "}
          <code>backend/.env</code> to enable live sign-in.
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-2 text-[11px] leading-relaxed text-rose-800">
      <ServerOff className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
      <span>
        Cannot reach FastAPI backend at <code>{status.apiBaseUrl}</code>. Start
        uvicorn on port 8000.
      </span>
    </div>
  );
}

