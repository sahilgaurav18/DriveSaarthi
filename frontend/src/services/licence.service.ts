import { api } from "@/lib/api-client";
import {
  BackendLicenceStatus,
  BackendLicenceTestResult,
  BackendLicenceType,
  LicenceApplicationReadApi,
  MessageResponse,
  PaginatedResponse,
} from "@/types/api";

export interface LicenceCreatePayload {
  student_id: string;
  licence_type?: BackendLicenceType;
  vehicle_class: string;
  application_number?: string | null;
  rto_office?: string | null;
  application_date?: string | null;
  slot_date?: string | null;
  test_date?: string | null;
  status?: BackendLicenceStatus;
  document_paths?: string[] | null;
  notes?: string | null;
}

export const licenceService = {
  list: (params?: {
    page?: number;
    page_size?: number;
    student_id?: string;
    licence_type?: BackendLicenceType;
    status?: BackendLicenceStatus;
  }) => api.get<PaginatedResponse<LicenceApplicationReadApi>>("/licences", { query: params }),

  get: (licenceId: string) =>
    api.get<LicenceApplicationReadApi>(`/licences/${licenceId}`),

  create: (payload: LicenceCreatePayload) =>
    api.post<LicenceApplicationReadApi>("/licences", payload),

  update: (
    licenceId: string,
    payload: Partial<Omit<LicenceCreatePayload, "student_id" | "licence_type">> & {
      test_result?: BackendLicenceTestResult;
      licence_number?: string | null;
      issue_date?: string | null;
      expiry_date?: string | null;
    }
  ) => api.patch<LicenceApplicationReadApi>(`/licences/${licenceId}`, payload),

  remove: (licenceId: string) =>
    api.delete<MessageResponse>(`/licences/${licenceId}`),
};

