import { api } from "@/lib/api-client";
import {
  BackendTransmissionType,
  BackendVehicleCategory,
  BackendVehicleStatus,
  MessageResponse,
  PaginatedResponse,
  VehicleReadApi,
} from "@/types/api";

export interface VehicleCreatePayload {
  registration_number: string;
  assigned_instructor_id?: string | null;
  make: string;
  model: string;
  year?: number | null;
  vehicle_type?: BackendVehicleCategory;
  transmission?: BackendTransmissionType;
  fuel_type?: string | null;
  dual_control?: boolean;
  color?: string | null;
  insurance_number?: string | null;
  insurance_expiry?: string | null;
  puc_expiry?: string | null;
  fitness_expiry?: string | null;
  last_service_date?: string | null;
  odometer_km?: number;
  next_service_due_km?: number | null;
  status?: BackendVehicleStatus;
  notes?: string | null;
}

export const vehicleService = {
  list: (params?: {
    page?: number;
    page_size?: number;
    status?: BackendVehicleStatus;
    vehicle_type?: BackendVehicleCategory;
  }) => api.get<PaginatedResponse<VehicleReadApi>>("/vehicles", { query: params }),

  get: (vehicleId: string) => api.get<VehicleReadApi>(`/vehicles/${vehicleId}`),

  create: (payload: VehicleCreatePayload) =>
    api.post<VehicleReadApi>("/vehicles", payload),

  update: (vehicleId: string, payload: Partial<VehicleCreatePayload>) =>
    api.patch<VehicleReadApi>(`/vehicles/${vehicleId}`, payload),

  remove: (vehicleId: string) =>
    api.delete<MessageResponse>(`/vehicles/${vehicleId}`),
};

