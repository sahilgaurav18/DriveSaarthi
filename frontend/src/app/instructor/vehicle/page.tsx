"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, Car } from "lucide-react";
import { useOwnerStore } from "@/components/owner/OwnerStoreProvider";
import { StatusPill } from "@/components/owner/StatusPill";
import { getMockSession } from "@/services/auth.service";
import { formatDateShort } from "@/services/owner-mock.service";

export default function InstructorVehiclePage() {
  const { instructors, vehicles, reportVehicleBreakdown } = useOwnerStore();
  const session = typeof window !== "undefined" ? getMockSession() : null;
  const me = useMemo(
    () =>
      instructors.find(
        (i) => i.email.toLowerCase() === (session?.email ?? "").toLowerCase()
      ) ?? instructors[0],
    [instructors, session]
  );

  const vehicle = vehicles.find((v) => v.id === me?.assignedVehicleId);
  const [issue, setIssue] = useState("");

  if (!vehicle) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
        No vehicle is currently assigned to you. Contact the school owner or desk staff.
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="text-lg font-bold text-slate-900">Assigned Vehicle</h1>
        <p className="text-xs text-slate-500">View vehicle health and report breakdowns immediately.</p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <Car className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-mono text-lg font-bold text-slate-900">{vehicle.reg}</h2>
              <p className="text-xs text-slate-500">{vehicle.model} • {vehicle.type} • {vehicle.fuelType} • {vehicle.year}</p>
            </div>
          </div>
          <StatusPill label={vehicle.status} />
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-xs sm:grid-cols-4">
          <div><dt className="text-slate-500">Odometer</dt><dd className="font-bold text-slate-900">{vehicle.odometerKm.toLocaleString("en-IN")} km</dd></div>
          <div><dt className="text-slate-500">Insurance Expiry</dt><dd className="font-semibold text-slate-800">{formatDateShort(vehicle.insuranceExpiry)}</dd></div>
          <div><dt className="text-slate-500">PUC Expiry</dt><dd className="font-semibold text-slate-800">{formatDateShort(vehicle.pucExpiry)}</dd></div>
          <div><dt className="text-slate-500">Next Service</dt><dd className="font-semibold text-slate-800">{formatDateShort(vehicle.nextServiceDate)}</dd></div>
        </dl>
      </section>

      <section className="rounded-xl border border-amber-200 bg-amber-50/60 p-5">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          <h2 className="text-sm font-bold text-amber-900">Report a Vehicle Problem / Breakdown</h2>
        </div>
        <p className="mt-1 text-xs text-amber-800">
          Reporting a breakdown moves this vehicle to <strong>Maintenance</strong> and notifies the Owner immediately so new bookings are blocked.
        </p>
        <form
          className="mt-3 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!issue.trim()) return;
            reportVehicleBreakdown(vehicle.id, issue.trim(), me?.name ?? "Instructor");
            setIssue("");
          }}
        >
          <textarea
            rows={3}
            required
            value={issue}
            onChange={(e) => setIssue(e.target.value)}
            placeholder="Describe the issue (e.g., clutch slipping on slope, puncture, overheating warning)..."
            className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs outline-none focus:border-amber-500"
          />
          <button
            type="submit"
            className="h-9 cursor-pointer rounded-lg bg-amber-600 px-4 text-xs font-semibold text-white hover:bg-amber-700"
          >
            Submit Breakdown Alert
          </button>
        </form>
      </section>
    </div>
  );
}

