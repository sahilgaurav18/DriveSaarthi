import { api } from "@/lib/api-client";
import { PaginatedResponse } from "@/types/api";

export interface OwnerSchoolSummaryApi {
  id: string;
  name: string;
  slug: string;
  email: string | null;
  phone: string | null;
  city: string | null;
  is_active: boolean;
}

export interface OwnerProfileReadApi {
  id: string;
  user_id: string;
  full_name: string;
  email: string | null;
  phone: string;
  address: string | null;
  business_name: string | null;
  business_address: string | null;
  business_phone: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  role: string;
  schools: OwnerSchoolSummaryApi[];
}

export interface OwnerTransactionItemApi {
  id: string;
  receipt_number: string;
  student_id: string;
  student_name: string | null;
  invoice_id: string | null;
  invoice_number: string | null;
  course_name: string | null;
  amount: string;
  refunded_amount: string;
  method: string;
  status: string;
  transaction_reference: string | null;
  paid_at: string;
}

export interface OwnerDashboardResponseApi {
  owner: OwnerProfileReadApi;
  school: OwnerSchoolSummaryApi;
  total_instructors: number;
  active_instructors: number;
  total_students: number;
  active_students: number;
  total_bookings: number;
  upcoming_bookings: number;
  completed_bookings_this_month: number;
  total_collected_revenue: string;
  monthly_revenue: string;
  total_expenses: string;
  net_revenue: string;
  pending_payments_amount: string;
  failed_payments_count: number;
  refunded_amount: string;
  recent_transactions: OwnerTransactionItemApi[];
}

export interface OwnerRevenueSummaryApi {
  start_date: string | null;
  end_date: string | null;
  total_revenue: string;
  net_revenue: string;
  total_successful_payments: { count: number; amount: string };
  pending_payments: { count: number; amount: string };
  failed_payments: { count: number; amount: string };
  refunded_payments: { count: number; amount: string };
  daily_revenue: string;
  weekly_revenue: string;
  monthly_revenue: string;
  yearly_revenue: string;
  by_course: Array<{
    course_id: string | null;
    course_name: string;
    amount: string;
    payment_count: number;
  }>;
  by_method: Record<string, string>;
  recent_transactions: OwnerTransactionItemApi[];
}

export interface RevenueBucketItemApi {
  period: string;
  gross_revenue: string;
  refunded_amount: string;
  net_revenue: string;
  payment_count: number;
}

export interface OwnerInstructorItemApi {
  id: string;
  employee_code: string;
  full_name: string;
  email: string | null;
  phone: string;
  licence_number: string;
  licence_expiry: string | null;
  assigned_courses: string[];
  availability: Record<string, unknown> | null;
  hourly_rate: string;
  max_daily_lessons: number;
  is_active: boolean;
  total_bookings: number;
  upcoming_bookings: number;
}

export interface OwnerStudentItemApi {
  id: string;
  admission_number: string;
  full_name: string;
  email: string | null;
  phone: string;
  status: string;
  admission_date: string;
  course_name: string | null;
  assigned_instructor_id: string | null;
  assigned_instructor_name: string | null;
  total_paid: string;
  pending_balance: string;
  total_bookings: number;
}

export const ownerService = {
  getMe: () => api.get<OwnerProfileReadApi>("/owners/me"),

  updateMe: (payload: {
    full_name?: string;
    phone?: string;
    address?: string;
    business_name?: string;
    business_address?: string;
    business_phone?: string;
  }) => api.patch<OwnerProfileReadApi>("/owners/me", payload),

  getDashboard: () => api.get<OwnerDashboardResponseApi>("/owners/dashboard"),

  listInstructors: (params?: {
    page?: number;
    page_size?: number;
    search?: string;
    is_active?: boolean;
  }) =>
    api.get<PaginatedResponse<OwnerInstructorItemApi>>("/owners/instructors", {
      query: params,
    }),

  getInstructor: (instructorId: string) =>
    api.get<OwnerInstructorItemApi & { recent_bookings: unknown[] }>(
      `/owners/instructors/${instructorId}`
    ),

  listStudents: (params?: {
    page?: number;
    page_size?: number;
    search?: string;
    status?: string;
  }) =>
    api.get<PaginatedResponse<OwnerStudentItemApi>>("/owners/students", {
      query: params,
    }),

  getStudent: (studentId: string) =>
    api.get<OwnerStudentItemApi & Record<string, unknown>>(
      `/owners/students/${studentId}`
    ),

  getRevenueSummary: (params?: { start_date?: string; end_date?: string }) =>
    api.get<OwnerRevenueSummaryApi>("/owners/revenue/summary", { query: params }),

  getDailyRevenue: (params?: { start_date?: string; end_date?: string }) =>
    api.get<RevenueBucketItemApi[]>("/owners/revenue/daily", { query: params }),

  getMonthlyRevenue: (params?: { start_date?: string; end_date?: string }) =>
    api.get<RevenueBucketItemApi[]>("/owners/revenue/monthly", { query: params }),

  listTransactions: (params?: {
    page?: number;
    page_size?: number;
    status?: string;
    method?: string;
    start_date?: string;
    end_date?: string;
  }) =>
    api.get<PaginatedResponse<OwnerTransactionItemApi>>(
      "/owners/revenue/transactions",
      { query: params }
    ),
};

