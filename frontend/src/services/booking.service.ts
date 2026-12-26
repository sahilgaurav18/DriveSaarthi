import { api } from "@/lib/api-client";
import {
  BackendBookingStatus,
  BookingReadApi,
  MessageResponse,
  PaginatedResponse,
} from "@/types/api";

export interface BookingCreatePayload {
  student_id: string;
  enrollment_id?: string | null;
  instructor_id: string;
  vehicle_id?: string | null;
  lesson_number?: number | null;
  scheduled_start: string;
  scheduled_end: string;
  pickup_location?: string | null;
  is_trial?: boolean;
  preferred_instructor_gender?: "female" | "male" | "non_binary" | "unspecified" | "any" | null;
  instructor_notes?: string | null;
}

export interface BookingAvailabilitySlotApi {
  scheduled_start: string;
  scheduled_end: string;
  instructor_id: string;
  instructor_name: string;
  instructor_gender: string | null;
  available: boolean;
}

export const bookingService = {
  list: (params?: {
    page?: number;
    page_size?: number;
    status?: BackendBookingStatus;
    instructor_id?: string;
    student_id?: string;
    vehicle_id?: string;
    start_from?: string;
    end_before?: string;
    is_trial?: boolean;
  }) => api.get<PaginatedResponse<BookingReadApi>>("/bookings", { query: params }),

  availability: (params: {
    date: string;
    duration_minutes?: number;
    instructor_gender?: "female" | "male" | "non_binary" | "unspecified" | "any";
    instructor_id?: string;
  }) => api.get<BookingAvailabilitySlotApi[]>("/bookings/availability", { query: params }),

  get: (bookingId: string) => api.get<BookingReadApi>(`/bookings/${bookingId}`),

  create: (payload: BookingCreatePayload) =>
    api.post<BookingReadApi>("/bookings", payload),

  cancel: (bookingId: string, cancellation_reason?: string | null) =>
    api.post<BookingReadApi>(`/bookings/${bookingId}/cancel`, { cancellation_reason }),

  convertTrial: (
    bookingId: string,
    payload: {
      course_id: string;
      assigned_instructor_id?: string | null;
      start_date?: string | null;
      agreed_fee?: number | string | null;
      discount_amount?: number | string;
      auto_create_invoice?: boolean;
    }
  ) => api.post(`/bookings/${bookingId}/convert-trial`, payload),

  update: (
    bookingId: string,
    payload: Partial<Omit<BookingCreatePayload, "student_id" | "enrollment_id">> & {
      status?: BackendBookingStatus;
      cancellation_reason?: string | null;
    }
  ) => api.patch<BookingReadApi>(`/bookings/${bookingId}`, payload),

  updateStatus: (
    bookingId: string,
    payload: {
      status: BackendBookingStatus;
      cancellation_reason?: string | null;
      instructor_notes?: string | null;
    }
  ) => api.patch<BookingReadApi>(`/bookings/${bookingId}/status`, payload),

  submitFeedback: (
    bookingId: string,
    payload: { rating: number; student_feedback?: string | null }
  ) => api.patch<BookingReadApi>(`/bookings/${bookingId}/feedback`, payload),

  remove: (bookingId: string) =>
    api.delete<MessageResponse>(`/bookings/${bookingId}`),
};

