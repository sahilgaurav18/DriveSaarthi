import { api } from "@/lib/api-client";
import { MessageResponse, PaginatedResponse } from "@/types/api";

export type BackendEnquiryStatus = "new" | "contacted" | "follow_up" | "converted" | "lost";

export interface EnquiryNoteApi {
  id: string;
  enquiry_id: string;
  author_user_id?: string | null;
  note: string;
  follow_up_date?: string | null;
  created_at: string;
}

export interface EnquiryReadApi {
  id: string;
  school_id: string;
  full_name: string;
  phone: string;
  email?: string | null;
  source: string;
  interested_course_id?: string | null;
  preferred_time?: string | null;
  status: BackendEnquiryStatus;
  follow_up_date?: string | null;
  assigned_staff_id?: string | null;
  converted_student_id?: string | null;
  notes?: string | null;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
  follow_up_notes: EnquiryNoteApi[];
}

export interface EnquiryCreatePayload {
  full_name: string;
  phone: string;
  email?: string | null;
  source?: string;
  interested_course_id?: string | null;
  preferred_time?: string | null;
  status?: BackendEnquiryStatus;
  follow_up_date?: string | null;
  assigned_staff_id?: string | null;
  notes?: string | null;
}

export const enquiryService = {
  list: (params?: {
    page?: number;
    page_size?: number;
    search?: string;
    status?: BackendEnquiryStatus;
    assigned_staff_id?: string;
    follow_up_before?: string;
    include_archived?: boolean;
  }) => api.get<PaginatedResponse<EnquiryReadApi>>("/enquiries", { query: params }),

  get: (enquiryId: string) => api.get<EnquiryReadApi>(`/enquiries/${enquiryId}`),

  create: (payload: EnquiryCreatePayload) =>
    api.post<EnquiryReadApi>("/enquiries", payload),

  update: (enquiryId: string, payload: Partial<EnquiryCreatePayload> & { is_archived?: boolean }) =>
    api.patch<EnquiryReadApi>(`/enquiries/${enquiryId}`, payload),

  addNote: (enquiryId: string, payload: { note: string; follow_up_date?: string | null }) =>
    api.post<EnquiryNoteApi>(`/enquiries/${enquiryId}/notes`, payload),

  convert: (
    enquiryId: string,
    payload: {
      course_id?: string | null;
      assigned_instructor_id?: string | null;
      agreed_fee?: number | string | null;
    }
  ) =>
    api.post<{
      enquiry: EnquiryReadApi;
      student_id: string;
      enrollment_id?: string | null;
      message: string;
    }>(`/enquiries/${enquiryId}/convert`, payload),

  archive: (enquiryId: string) =>
    api.delete<MessageResponse>(`/enquiries/${enquiryId}`),
};

