import { api } from "@/lib/api-client";
import {
  BackendSubscriptionStatus,
  BackendUserRole,
  MessageResponse,
  PaginatedResponse,
  SchoolMemberRead,
  SchoolRead,
} from "@/types/api";

export const schoolService = {
  listAll: (params?: { page?: number; page_size?: number }) =>
    api.get<PaginatedResponse<SchoolRead>>("/schools", { query: params }),

  getCurrent: () => api.get<SchoolRead>("/schools/current"),

  updateCurrent: (
    payload: Partial<
      Pick<
        SchoolRead,
        | "name"
        | "registration_number"
        | "rto_code"
        | "email"
        | "phone"
        | "address"
        | "city"
        | "state"
        | "pincode"
        | "country"
        | "lesson_open_hour"
        | "lesson_close_hour"
        | "operating_timezone"
        | "late_cancel_hours"
        | "extra_lesson_fee"
        | "default_gst_rate"
        | "is_active"
      >
    >
  ) => api.patch<SchoolRead>("/schools/current", payload),

  register: (payload: {
    name: string;
    slug?: string;
    registration_number?: string;
    rto_code?: string;
    email?: string;
    phone?: string;
    address?: string;
    city?: string;
    state?: string;
    pincode?: string;
    country?: string;
  }) => api.post<SchoolRead>("/schools/register", payload, { skipSchoolHeader: true }),

  listMembers: () => api.get<SchoolMemberRead[]>("/schools/members"),

  createStaff: (payload: {
    full_name: string;
    email: string;
    phone: string;
    create_login: boolean;
    temp_password?: string;
  }) => api.post<SchoolMemberRead>("/schools/staff", payload),

  addMember: (payload: { user_email: string; role: BackendUserRole }) =>
    api.post<SchoolMemberRead>("/schools/members", payload),

  updateMember: (memberId: string, payload: { role?: BackendUserRole; is_active?: boolean }) =>
    api.patch<SchoolMemberRead>(`/schools/members/${memberId}`, payload),

  updateMemberAccount: (
    memberId: string,
    payload: { is_active?: boolean; temp_password?: string }
  ) => api.patch<SchoolMemberRead>(`/schools/members/${memberId}/account`, payload),

  removeMember: (memberId: string) =>
    api.delete<MessageResponse>(`/schools/members/${memberId}`),

  adminUpdate: (
    schoolId: string,
    payload: {
      subscription_plan?: string;
      subscription_status?: BackendSubscriptionStatus;
      is_active?: boolean;
    }
  ) => api.patch<SchoolRead>(`/schools/${schoolId}/admin`, payload),
};

