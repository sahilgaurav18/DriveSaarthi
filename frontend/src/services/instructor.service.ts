import { api } from "@/lib/api-client";
import { InstructorReadApi, MessageResponse, PaginatedResponse } from "@/types/api";

export interface InstructorCreatePayload {
  user_id?: string | null;
  assigned_vehicle_id?: string | null;
  employee_code?: string | null;
  full_name: string;
  email?: string | null;
  phone: string;
  gender?: "female" | "male" | "non_binary" | "unspecified" | null;
  licence_number?: string | null;
  licence_expiry?: string | null;
  specializations?: string[] | null;
  hourly_rate?: number | string;
  max_daily_lessons?: number;
  working_hours?: Record<string, unknown> | null;
  is_active?: boolean;
  create_login?: boolean;
  login_email?: string | null;
  temp_password?: string | null;
}

export const instructorService = {
  list: (params?: {
    page?: number;
    page_size?: number;
    is_active?: boolean;
    gender?: "female" | "male" | "non_binary" | "unspecified";
    search?: string;
  }) => api.get<PaginatedResponse<InstructorReadApi>>("/instructors", { query: params }),

  get: (instructorId: string) =>
    api.get<InstructorReadApi>(`/instructors/${instructorId}`),

  create: (payload: InstructorCreatePayload) =>
    api.post<InstructorReadApi>("/instructors", payload),

  update: (instructorId: string, payload: Partial<InstructorCreatePayload>) =>
    api.patch<InstructorReadApi>(`/instructors/${instructorId}`, payload),

  updateAccount: (
    instructorId: string,
    payload: { login_email?: string; temp_password?: string; is_active?: boolean }
  ) => api.patch<InstructorReadApi>(`/instructors/${instructorId}/account`, payload),

  remove: (instructorId: string) =>
    api.delete<MessageResponse>(`/instructors/${instructorId}`),
};

