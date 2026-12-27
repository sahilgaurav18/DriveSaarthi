import { api } from "@/lib/api-client";
import { MessageResponse, PaginatedResponse } from "@/types/api";

export type MaintenanceCategoryApi =
  | "service"
  | "repair"
  | "tyre"
  | "fuel"
  | "insurance"
  | "puc"
  | "inspection"
  | "other";

export type MaintenanceStatusApi = "scheduled" | "in_progress" | "completed";

export interface MaintenanceReadApi {
  id: string;
  school_id: string;
  vehicle_id: string;
  category: MaintenanceCategoryApi;
  description: string;
  service_date: string;
  next_service_date?: string | null;
  cost: string | number;
  odometer_km?: number | null;
  provider?: string | null;
  status: MaintenanceStatusApi;
  notes?: string | null;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface MaintenanceSummaryApi {
  total_records: number;
  total_cost: string | number;
  by_category: Record<string, string | number>;
  upcoming_reminders: MaintenanceReadApi[];
}

export interface MaintenanceCreatePayload {
  vehicle_id: string;
  category: MaintenanceCategoryApi;
  description: string;
  service_date: string;
  next_service_date?: string | null;
  cost?: number | string;
  odometer_km?: number | null;
  provider?: string | null;
  status?: MaintenanceStatusApi;
  notes?: string | null;
}

export const maintenanceService = {
  list: (params?: {
    page?: number;
    page_size?: number;
    vehicle_id?: string;
    category?: MaintenanceCategoryApi;
    status?: MaintenanceStatusApi;
    include_archived?: boolean;
  }) => api.get<PaginatedResponse<MaintenanceReadApi>>("/maintenance", { query: params }),

  summary: (withinDays = 30) =>
    api.get<MaintenanceSummaryApi>("/maintenance/summary", { query: { within_days: withinDays } }),

  create: (payload: MaintenanceCreatePayload) =>
    api.post<MaintenanceReadApi>("/maintenance", payload),

  reportIssue: (payload: { vehicle_id: string; description: string }) =>
    api.post<MaintenanceReadApi>("/maintenance/issues", payload),

  update: (recordId: string, payload: Partial<Omit<MaintenanceCreatePayload, "vehicle_id">> & { is_archived?: boolean }) =>
    api.patch<MaintenanceReadApi>(`/maintenance/${recordId}`, payload),

  archive: (recordId: string) =>
    api.delete<MessageResponse>(`/maintenance/${recordId}`),
};

