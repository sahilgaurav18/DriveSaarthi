"use client";

import React from "react";
import Link from "next/link";
import { Car, Plus } from "lucide-react";
import { VehicleStatus } from "@/types/owner";
import { useOwnerStore } from "./OwnerStoreProvider";
import { StatusPill } from "./StatusPill";

export function LiveFleetCard() {
  const { vehicles, instructors, updateVehicleStatus, openQuickAction } = useOwnerStore();

  const available = vehicles.filter((v) => v.status === "Available").length;
  const inLesson = vehicles.filter((v) => v.status === "In Lesson").length;
  const maintenance = vehicles.filter((v) => v.status === "Maintenance").length;

  return (
    <section className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Live Fleet Status</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {available} available • {inLesson} in lesson • {maintenance} maintenance
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <Link
            href="/owner/vehicles"
            className="text-[11px] font-semibold text-indigo-700 hover:underline"
          >
            Manage
          </Link>
          <button
            type="button"
            onClick={() => openQuickAction("add-vehicle")}
            className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-700"
          >
            <Plus className="h-3 w-3" />
            Add
          </button>
        </div>
      </div>

      <div className="mt-3 flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className="bg-teal-500 transition-all duration-300"
          style={{ width: `${(available / Math.max(vehicles.length, 1)) * 100}%` }}
        />
        <div
          className="bg-indigo-500 transition-all duration-300"
          style={{ width: `${(inLesson / Math.max(vehicles.length, 1)) * 100}%` }}
        />
        <div
          className="bg-amber-400 transition-all duration-300"
          style={{ width: `${(maintenance / Math.max(vehicles.length, 1)) * 100}%` }}
        />
      </div>

      <ul className="mt-3.5 divide-y divide-slate-100">
        {vehicles.slice(0, 6).map((v) => {
          const ins = instructors.find((i) => i.id === v.assignedInstructorId);
          return (
            <li
              key={v.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                  <Car className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate font-mono text-xs font-semibold text-slate-900">
                    {v.reg}{" "}
                    <span className="font-sans font-normal text-slate-500">({v.type})</span>
                  </p>
                  <p className="truncate text-[11px] text-slate-500">
                    {v.model} • {ins?.name ?? "Unassigned"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <StatusPill label={v.status} />
                <select
                  aria-label={`Update status for ${v.reg}`}
                  value={v.status}
                  onChange={(e) => updateVehicleStatus(v.id, e.target.value as VehicleStatus)}
                  className="cursor-pointer rounded-md border border-slate-200 bg-white px-1.5 py-1 text-[10px] font-medium text-slate-600 outline-none hover:border-indigo-400"
                >
                  <option value="Available">Available</option>
                  <option value="In Lesson">In Lesson</option>
                  <option value="Maintenance">Maintenance</option>
                </select>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
