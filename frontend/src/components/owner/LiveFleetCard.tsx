"use client";

import React from "react";
import Link from "next/link";
import { Car, Plus } from "lucide-react";
import { VehicleStatus } from "@/types/owner";
import { useOwnerStore } from "./OwnerStoreProvider";
import { StatusPill } from "./StatusPill";

export const LiveFleetCard = React.memo(function LiveFleetCard() {
  const { vehicles, instructors, updateVehicleStatus, openQuickAction } = useOwnerStore();

  const available = vehicles.filter((v) => v.status === "Available").length;
  const inLesson = vehicles.filter((v) => v.status === "In Lesson").length;
  const maintenance = vehicles.filter((v) => v.status === "Maintenance").length;

  return (
    <section className="flex h-full flex-col rounded-2xl border border-[#E8EDF4] bg-white p-5 shadow-[0_1px_3px_rgba(23,43,77,0.04)] transition-shadow duration-200 hover:shadow-[0_8px_24px_-12px_rgba(23,43,77,0.12)]">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[#172B4D]">Live Fleet Status</h2>
          <p className="mt-0.5 text-xs text-[#64748B] tabular-nums">
            {available} available • {inLesson} in lesson • {maintenance} maintenance
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <Link
            href="/owner/vehicles"
            className="text-[11px] font-semibold text-[#3978E8] hover:underline"
          >
            Manage
          </Link>
          <button
            type="button"
            onClick={() => openQuickAction("add-vehicle")}
            className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-[#E8EDF4] bg-white px-2 text-[11px] font-semibold text-[#172B4D] transition-all duration-150 hover:border-[#3978E8]/50 hover:text-[#3978E8] active:scale-[0.98]"
          >
            <Plus className="h-3 w-3" />
            Add
          </button>
        </div>
      </div>

      <div className="mt-3.5 flex h-2 w-full overflow-hidden rounded-full bg-[#F5F7FB]">
        <div
          className="bg-[#17AFA0] transition-all duration-300"
          style={{ width: `${(available / Math.max(vehicles.length, 1)) * 100}%` }}
        />
        <div
          className="bg-[#3978E8] transition-all duration-300"
          style={{ width: `${(inLesson / Math.max(vehicles.length, 1)) * 100}%` }}
        />
        <div
          className="bg-[#F59E0B] transition-all duration-300"
          style={{ width: `${(maintenance / Math.max(vehicles.length, 1)) * 100}%` }}
        />
      </div>

      {vehicles.length === 0 ? (
        <div className="mt-5 flex flex-1 items-center justify-center rounded-xl border border-dashed border-[#E8EDF4] bg-[#F5F7FB]/70 p-6 text-center text-xs text-[#64748B]">
          No training vehicles added yet.
        </div>
      ) : (
        <ul className="mt-3.5 divide-y divide-[#E8EDF4]">
          {vehicles.slice(0, 6).map((v) => {
            const ins = instructors.find((i) => i.id === v.assignedInstructorId);
            return (
              <li
                key={v.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F5F7FB] text-[#172B4D]">
                    <Car className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs font-semibold text-[#172B4D]">
                      {v.reg}{" "}
                      <span className="font-sans font-normal text-[#64748B]">({v.type})</span>
                    </p>
                    <p className="truncate text-[11px] text-[#64748B]">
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
                    className="cursor-pointer rounded-md border border-[#E8EDF4] bg-white px-1.5 py-1 text-[10px] font-medium text-[#64748B] outline-none transition-colors hover:border-[#3978E8]"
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
      )}
    </section>
  );
});
