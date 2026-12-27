import { api } from "@/lib/api-client";
import { MessageResponse, PaginatedResponse } from "@/types/api";


export type BackendEnquiryStatus =
  | "new"
  | "assigned"
  | "in_progress"
  | "responded"
  | "closed"
  | "contacted"
  | "follow_up"
  | "admission_interested"
  | "converted"
  | "lost";

export interface EnquiryNoteApi {
  id: string;
  enquiry_id: string;
  author_user_id?: string | null;
  note: string;
  is_internal: boolean;
  follow_up_date?: string | null;
  created_at: string;
}

export interface EnquiryReadApi {
  id: string;
  school_id: string;
  full_name: string;
  subject?: string | null;
  user_id?: string | null;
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
  owner_approval_status?: "pending" | "approved" | "rejected" | null;
  owner_approval_reason?: string | null;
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
  submitSupport: (payload: {
    school_id: string;
    subject: string;
    message: string;
    interested_course_id?: string | null;
  }) => api.post<EnquiryReadApi>("/enquiries/mine", payload),

  listSupport: () => api.get<EnquiryReadApi[]>("/enquiries/mine"),

  listPublicSchools: () =>
    api.get<{ id: string; name: string; slug: string; city: string | null }[]>(
      "/public/schools",
      { skipAuth: true, skipSchoolHeader: true }
    ),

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

  addNote: (
    enquiryId: string,
    payload: {
      note: string;
      follow_up_date?: string | null;
      is_internal?: boolean;
    }
  ) =>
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

  listOwnerApprovals: () => api.get<EnquiryReadApi[]>("/enquiries/approvals"),

  decideOwnerApproval: (
    enquiryId: string,
    payload: { status: "approved" | "rejected"; decision_note: string }
  ) => api.post<EnquiryReadApi>(`/enquiries/${enquiryId}/approval`, payload),
};

