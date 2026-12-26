"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Car,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wrench,
} from "lucide-react";
import {
  addDaysISO,
  daysUntil,
  formatDateShort,
  formatINR,
  getTodayISO,
} from "@/services/owner-mock.service";
import { MaintenanceRecord, VehicleRecord, VehicleStatus } from "@/types/owner";
import { ConfirmDialog } from "../ConfirmDialog";
import { ModalShell } from "../ModalShell";
import { useOwnerStore } from "../OwnerStoreProvider";
import { StatusPill } from "../StatusPill";

const inputCls =
  "mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

export function VehiclesModule() {
  const {
    vehicles,
    instructors,
    lessons,
    globalSearch,
    addVehicle,
    updateVehicle,
    updateVehicleStatus,
    deleteVehicle,
    addMaintenanceRecord,
    deleteMaintenanceRecord,
  } = useOwnerStore();

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"All" | "Car" | "Scooter">("All");
  const [statusFilter, setStatusFilter] = useState<"All" | VehicleStatus>("All");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<VehicleRecord | null>(null);
  const [maintVehicleId, setMaintVehicleId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    reg: "",
    model: "",
    type: "Car" as "Car" | "Scooter",
    fuelType: "Petrol" as "Petrol" | "CNG" | "Electric",
    year: "2024",
    odometerKm: "10000",
    status: "Available" as VehicleStatus,
    assignedInstructorId: "",
    insuranceExpiry: addDaysISO(getTodayISO(), 365),
    pucExpiry: addDaysISO(getTodayISO(), 180),
    fitnessExpiry: addDaysISO(getTodayISO(), 730),
    nextServiceKm: "15000",
    nextServiceDate: addDaysISO(getTodayISO(), 90),
  });

  const [maintForm, setMaintForm] = useState({
    date: getTodayISO(),
    type: "Service" as MaintenanceRecord["type"],
    description: "",
    cost: "",
    odometerKm: "",
    status: "Completed" as MaintenanceRecord["status"],
  });

  const filtered = useMemo(() => {
    const q = (search || globalSearch).trim().toLowerCase();
    return vehicles.filter((v) => {
      if (typeFilter !== "All" && v.type !== typeFilter) return false;
      if (statusFilter !== "All" && v.status !== statusFilter) return false;
      if (!q) return true;
      const ins = instructors.find((i) => i.id === v.assignedInstructorId);
      return `${v.reg} ${v.model} ${v.type} ${ins?.name ?? ""}`.toLowerCase().includes(q);
    });
  }, [vehicles, instructors, search, globalSearch, typeFilter, statusFilter]);

  const openAdd = () => {
    const today = getTodayISO();
    setEditing(null);
    setError(null);
    setForm({
      reg: "",
      model: "",
      type: "Car",
      fuelType: "Petrol",
      year: "2025",
      odometerKm: "0",
      status: "Available",
      assignedInstructorId: "",
      insuranceExpiry: addDaysISO(today, 365),
      pucExpiry: addDaysISO(today, 180),
      fitnessExpiry: addDaysISO(today, 730),
      nextServiceKm: "5000",
      nextServiceDate: addDaysISO(today, 90),
    });
    setFormOpen(true);
  };

  const openEdit = (v: VehicleRecord) => {
    setEditing(v);
    setError(null);
    setForm({
      reg: v.reg,
      model: v.model,
      type: v.type,
      fuelType: v.fuelType,
      year: String(v.year),
      odometerKm: String(v.odometerKm),
      status: v.status,
      assignedInstructorId: v.assignedInstructorId,
      insuranceExpiry: v.insuranceExpiry,
      pucExpiry: v.pucExpiry,
      fitnessExpiry: v.fitnessExpiry,
      nextServiceKm: String(v.nextServiceKm),
      nextServiceDate: v.nextServiceDate,
    });
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.reg.trim()) return setError("Registration number is required.");
    if (!form.model.trim()) return setError("Vehicle model is required.");
    const payload = {
      reg: form.reg.trim().toUpperCase(),
      model: form.model.trim(),
      type: form.type,
      fuelType: form.fuelType,
      year: Number(form.year) || 2024,
      odometerKm: Math.max(0, Number(form.odometerKm) || 0),
      status: form.status,
      assignedInstructorId: form.assignedInstructorId,
      insuranceExpiry: form.insuranceExpiry,
      pucExpiry: form.pucExpiry,
      fitnessExpiry: form.fitnessExpiry,
      nextServiceKm: Math.max(0, Number(form.nextServiceKm) || 0),
      nextServiceDate: form.nextServiceDate,
    };
    if (editing) updateVehicle(editing.id, payload);
    else addVehicle(payload);
    setFormOpen(false);
  };

  const maintVehicle = vehicles.find((v) => v.id === maintVehicleId) ?? null;
  const deleteTarget = vehicles.find((v) => v.id === deleteId);

  const availCount = vehicles.filter((v) => v.status === "Available").length;
  const inLessonCount = vehicles.filter((v) => v.status === "In Lesson").length;
  const maintCount = vehicles.filter((v) => v.status === "Maintenance").length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-slate-900">Vehicle Management</h1>
          <p className="text-xs text-slate-500">
            {vehicles.length} vehicles • {availCount} available, {inLessonCount} in lesson, {maintCount} maintenance
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          <Plus className="h-3.5 w-3.5" /> Add Vehicle
        </button>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search reg no., model..."
              className="h-8.5 w-full rounded-lg border border-slate-200 bg-[#F6F7F9] pl-8 pr-3 text-xs outline-none focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100"
            />
          </div>
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)} className="h-8.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700">
            <option value="All">All Types</option>
            <option value="Car">Cars</option>
            <option value="Scooter">Scooters</option>
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} className="h-8.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700">
            <option value="All">All Status</option>
            <option value="Available">Available</option>
            <option value="In Lesson">In Lesson</option>
            <option value="Maintenance">Maintenance</option>
          </select>
        </div>

        <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[860px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-3.5 py-2.5">Vehicle</th>
                <th className="px-3.5 py-2.5">Instructor</th>
                <th className="px-3.5 py-2.5">Insurance Expiry</th>
                <th className="px-3.5 py-2.5">PUC Expiry</th>
                <th className="px-3.5 py-2.5">Lessons</th>
                <th className="px-3.5 py-2.5">Status</th>
                <th className="px-3.5 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((v) => {
                const ins = instructors.find((i) => i.id === v.assignedInstructorId);
                const insDays = daysUntil(v.insuranceExpiry);
                const pucDays = daysUntil(v.pucExpiry);
                const assignedLessons = lessons.filter((l) => l.vehicleId === v.id && l.status !== "Cancelled").length;
                return (
                  <tr key={v.id} className="hover:bg-slate-50/80">
                    <td className="px-3.5 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600"><Car className="h-4 w-4" /></span>
                        <div>
                          <p className="font-mono font-semibold text-slate-900">{v.reg}</p>
                          <p className="text-[11px] text-slate-500">{v.model} • {v.type} • {v.fuelType}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-700">{ins?.name ?? "Unassigned"}</td>
                    <td className="px-3.5 py-2.5">
                      <span className={`inline-flex items-center gap-1 ${insDays <= 30 ? "font-semibold text-rose-600" : "text-slate-700"}`}>
                        {insDays <= 30 && <AlertTriangle className="h-3 w-3" />}
                        {formatDateShort(v.insuranceExpiry)}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5">
                      <span className={`inline-flex items-center gap-1 ${pucDays <= 20 ? "font-semibold text-amber-700" : "text-slate-700"}`}>
                        {pucDays <= 20 && <AlertTriangle className="h-3 w-3" />}
                        {formatDateShort(v.pucExpiry)}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 font-semibold text-slate-700">{assignedLessons}</td>
                    <td className="px-3.5 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <StatusPill label={v.status} />
                        <select
                          value={v.status}
                          onChange={(e) => updateVehicleStatus(v.id, e.target.value as VehicleStatus)}
                          className="rounded border border-slate-200 bg-white px-1 py-0.5 text-[10px]"
                        >
                          <option value="Available">Available</option>
                          <option value="In Lesson">In Lesson</option>
                          <option value="Maintenance">Maintenance</option>
                        </select>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setMaintVehicleId(v.id);
                            setMaintForm({
                              date: getTodayISO(),
                              type: "Service",
                              description: "",
                              cost: "",
                              odometerKm: String(v.odometerKm),
                              status: "Completed",
                            });
                          }}
                          title="Maintenance records"
                          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-slate-200 px-2 text-[10px] font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-700"
                        >
                          <Wrench className="h-3 w-3" /> Logs ({v.maintenanceRecords.length})
                        </button>
                        <button type="button" onClick={() => openEdit(v)} title="Edit vehicle" className="cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"><Pencil className="h-3.5 w-3.5" /></button>
                        <button type="button" onClick={() => setDeleteId(v.id)} title="Delete vehicle" className="cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-3.5 w-3.5" /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add / Edit Modal */}
      <ModalShell open={formOpen} onClose={() => setFormOpen(false)} title={editing ? `Edit Vehicle (${editing.reg})` : "Add Vehicle"} size="lg">
        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          {error && (
            <p className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" /> {error}
            </p>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div><label className="text-xs font-semibold text-slate-700">Registration No. *</label><input className={inputCls} value={form.reg} onChange={(e) => setForm({ ...form, reg: e.target.value })} placeholder="MH-12-FG-19" /></div>
            <div><label className="text-xs font-semibold text-slate-700">Model *</label><input className={inputCls} value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} /></div>
            <div><label className="text-xs font-semibold text-slate-700">Type</label><select className={inputCls} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as "Car" | "Scooter" })}><option value="Car">Car</option><option value="Scooter">Scooter</option></select></div>
            <div><label className="text-xs font-semibold text-slate-700">Fuel</label><select className={inputCls} value={form.fuelType} onChange={(e) => setForm({ ...form, fuelType: e.target.value as "Petrol" | "CNG" | "Electric" })}><option>Petrol</option><option>CNG</option><option>Electric</option></select></div>
            <div><label className="text-xs font-semibold text-slate-700">Year</label><input type="number" className={inputCls} value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} /></div>
            <div><label className="text-xs font-semibold text-slate-700">Odometer (km)</label><input type="number" className={inputCls} value={form.odometerKm} onChange={(e) => setForm({ ...form, odometerKm: e.target.value })} /></div>
            <div><label className="text-xs font-semibold text-slate-700">Insurance Expiry</label><input type="date" className={inputCls} value={form.insuranceExpiry} onChange={(e) => setForm({ ...form, insuranceExpiry: e.target.value })} /></div>
            <div><label className="text-xs font-semibold text-slate-700">PUC Expiry</label><input type="date" className={inputCls} value={form.pucExpiry} onChange={(e) => setForm({ ...form, pucExpiry: e.target.value })} /></div>
            <div><label className="text-xs font-semibold text-slate-700">Fitness Expiry</label><input type="date" className={inputCls} value={form.fitnessExpiry} onChange={(e) => setForm({ ...form, fitnessExpiry: e.target.value })} /></div>
            <div><label className="text-xs font-semibold text-slate-700">Next Service Date</label><input type="date" className={inputCls} value={form.nextServiceDate} onChange={(e) => setForm({ ...form, nextServiceDate: e.target.value })} /></div>
            <div><label className="text-xs font-semibold text-slate-700">Assigned Instructor</label><select className={inputCls} value={form.assignedInstructorId} onChange={(e) => setForm({ ...form, assignedInstructorId: e.target.value })}><option value="">Unassigned</option>{instructors.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></div>
            <div><label className="text-xs font-semibold text-slate-700">Status</label><select className={inputCls} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as VehicleStatus })}><option>Available</option><option>In Lesson</option><option>Maintenance</option></select></div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="h-9 cursor-pointer rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700">Cancel</button>
            <button type="submit" className="h-9 cursor-pointer rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-indigo-700">Save Vehicle</button>
          </div>
        </form>
      </ModalShell>

      {/* Maintenance Records Modal */}
      <ModalShell
        open={Boolean(maintVehicle)}
        onClose={() => setMaintVehicleId(null)}
        title={maintVehicle ? `Maintenance Logs — ${maintVehicle.reg}` : ""}
        subtitle={maintVehicle ? `${maintVehicle.model} • Odometer ${maintVehicle.odometerKm.toLocaleString("en-IN")} km • Total spend ${formatINR(maintVehicle.maintenanceRecords.reduce((a, b) => a + b.cost, 0))}` : ""}
        size="lg"
      >
        {maintVehicle && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!maintForm.description.trim()) return;
                addMaintenanceRecord(maintVehicle.id, {
                  date: maintForm.date || getTodayISO(),
                  type: maintForm.type,
                  description: maintForm.description.trim(),
                  cost: Math.max(0, Number(maintForm.cost) || 0),
                  odometerKm: Math.max(0, Number(maintForm.odometerKm) || maintVehicle.odometerKm),
                  status: maintForm.status,
                });
                setMaintForm({ ...maintForm, description: "", cost: "" });
              }}
              className="grid grid-cols-1 gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-3"
            >
              <div><label className="text-[11px] font-semibold text-slate-600">Type</label><select className={inputCls} value={maintForm.type} onChange={(e) => setMaintForm({ ...maintForm, type: e.target.value as MaintenanceRecord["type"] })}><option>Service</option><option>Repair</option><option>Breakdown</option><option>Fine / Challan</option><option>Insurance</option><option>Tyre</option><option>Fuel</option><option>Other</option></select></div>
              <div><label className="text-[11px] font-semibold text-slate-600">Date</label><input type="date" className={inputCls} value={maintForm.date} onChange={(e) => setMaintForm({ ...maintForm, date: e.target.value })} /></div>
              <div><label className="text-[11px] font-semibold text-slate-600">Cost (₹)</label><input type="number" className={inputCls} value={maintForm.cost} onChange={(e) => setMaintForm({ ...maintForm, cost: e.target.value })} placeholder="0" /></div>
              <div className="sm:col-span-2"><label className="text-[11px] font-semibold text-slate-600">Description *</label><input className={inputCls} value={maintForm.description} onChange={(e) => setMaintForm({ ...maintForm, description: e.target.value })} placeholder="e.g., Oil change, brake pad check" /></div>
              <div className="flex items-end"><button type="submit" className="h-9 w-full cursor-pointer rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-indigo-700">Add Log</button></div>
            </form>

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[10px] font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2">Details</th>
                    <th className="px-3 py-2 text-right">Cost</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {maintVehicle.maintenanceRecords.length === 0 ? (
                    <tr><td colSpan={5} className="px-3 py-6 text-center text-slate-400">No maintenance records logged yet.</td></tr>
                  ) : maintVehicle.maintenanceRecords.map((m) => (
                    <tr key={m.id}>
                      <td className="px-3 py-2 text-slate-600">{formatDateShort(m.date)}</td>
                      <td className="px-3 py-2 font-semibold text-slate-800">{m.type}</td>
                      <td className="px-3 py-2 text-slate-600">{m.description}</td>
                      <td className="px-3 py-2 text-right font-semibold">{formatINR(m.cost)}</td>
                      <td className="px-3 py-2 text-right">
                        <button type="button" onClick={() => deleteMaintenanceRecord(maintVehicle.id, m.id)} className="cursor-pointer rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-3.5 w-3.5" /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </ModalShell>

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Delete vehicle?"
        description={deleteTarget ? `Remove ${deleteTarget.reg} (${deleteTarget.model}) from your fleet?` : ""}
        confirmLabel="Delete Vehicle"
        onCancel={() => setDeleteId(null)}
        onConfirm={() => {
          if (deleteId) deleteVehicle(deleteId);
          setDeleteId(null);
        }}
      />
    </div>
  );
}

