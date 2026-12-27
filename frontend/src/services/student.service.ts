import { api } from "@/lib/api-client";
import {
  BackendEnrollmentStatus,
  BackendStudentStatus,
  EnrollmentReadApi,
  MessageResponse,
  PaginatedResponse,
  StudentCertificateItemApi,
  StudentEnrollmentOverviewApi,
  StudentOrderResponseApi,
  StudentPaymentReceiptApi,
  StudentPortalOverviewApi,
  StudentReadApi,
} from "@/types/api";

export interface StudentCreatePayload {
  user_id?: string | null;
  admission_number?: string | null;
  full_name: string;
  email?: string | null;
  phone: string;
  date_of_birth?: string | null;
  gender?: string | null;
  blood_group?: string | null;
  guardian_name?: string | null;
  emergency_contact_name?: string | null;
  emergency_contact_phone?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  id_proof_type?: string | null;
  id_proof_number?: string | null;
  admission_date?: string | null;
  status?: BackendStudentStatus;
  notes?: string | null;
}

export interface EnrollmentCreatePayload {
  course_id: string;
  assigned_instructor_id?: string | null;
  start_date?: string | null;
  target_completion_date?: string | null;
  agreed_fee?: number | string | null;
  discount_amount?: number | string;
  auto_create_invoice?: boolean;
}

export const studentService = {
  list: (params?: {
    page?: number;
    page_size?: number;
    status?: BackendStudentStatus;
    search?: string;
  }) => api.get<PaginatedResponse<StudentReadApi>>("/students", { query: params }),

  get: (studentId: string) => api.get<StudentReadApi>(`/students/${studentId}`),

  getMe: () => api.get<StudentReadApi>("/students/me"),

  getOverview: () => api.get<StudentPortalOverviewApi>("/students/me/overview"),

  listMyEnrollments: () =>
    api.get<StudentEnrollmentOverviewApi[]>("/students/me/enrollments"),

  listMyCertificates: () =>
    api.get<StudentCertificateItemApi[]>("/students/me/certificates"),

  getMyReceipt: (paymentId: string) =>
    api.get<StudentPaymentReceiptApi>(`/students/me/receipts/${paymentId}`),

  createCourseOrder: (payload: {
    course_id: string;
    preferred_instructor_id?: string | null;
    start_date?: string | null;
    notes?: string | null;
  }) => api.post<StudentOrderResponseApi>("/students/me/course-orders", payload),

  listMyAdmissions: () => api.get<StudentReadApi[]>("/students/my-admissions"),

  updateAdmission: (
    studentId: string,
    payload: {
      admission_status: string;
      confirmation_note?: string | null;
    }
  ) => api.patch<StudentReadApi>(`/students/${studentId}/admission`, payload),

  linkRegistration: (studentId: string, email: string) =>
    api.post<StudentReadApi>(`/students/${studentId}/link-registration`, { email }),

  updateMe: (payload: Partial<StudentCreatePayload>) =>
    api.patch<StudentReadApi>("/students/me", payload),

  create: (payload: StudentCreatePayload) =>
    api.post<StudentReadApi>("/students", {
      ...payload,
      user_id: null,
      status: "inquiry",
    }),

  update: (studentId: string, payload: Partial<StudentCreatePayload>) =>
    api.patch<StudentReadApi>(`/students/${studentId}`, payload),

  remove: (studentId: string) =>
    api.delete<MessageResponse>(`/students/${studentId}`),

  invite: (studentId: string) =>
    api.post<{
      invitation_id: string;
      student_id: string;
      email: string;
      expires_at: string;
      activation_path: string;
      message: string;
    }>(`/students/${studentId}/invite`),

  listEnrollments: (studentId: string) =>
    api.get<EnrollmentReadApi[]>(`/students/${studentId}/enrollments`),

  enroll: (studentId: string, payload: EnrollmentCreatePayload) =>
    api.post<EnrollmentReadApi>(`/students/${studentId}/enrollments`, payload),

  updateEnrollment: (
    studentId: string,
    enrollmentId: string,
    payload: {
      assigned_instructor_id?: string | null;
      start_date?: string | null;
      target_completion_date?: string | null;
      status?: BackendEnrollmentStatus;
      completed_lessons?: number;
    }
  ) =>
    api.patch<EnrollmentReadApi>(
      `/students/${studentId}/enrollments/${enrollmentId}`,
      payload
    ),

  attachSignature: (
    studentId: string,
    enrollmentId: string,
    payload: { signature_document_path: string; signed_by_name: string }
  ) =>
    api.post<EnrollmentReadApi>(
      `/students/${studentId}/enrollments/${enrollmentId}/signature`,
      payload
    ),
};

