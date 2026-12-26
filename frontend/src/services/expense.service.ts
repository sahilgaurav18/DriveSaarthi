import { api } from "@/lib/api-client";
import { BackendPaymentMethod, MessageResponse, PaginatedResponse } from "@/types/api";

export type ExpenseCategoryApi =
  | "fuel"
  | "maintenance"
  | "salary"
  | "rent"
  | "insurance"
  | "utilities"
  | "marketing"
  | "rto"
  | "other";

export interface ExpenseReadApi {
  id: string;
  school_id: string;
  category: ExpenseCategoryApi;
  description: string;
  amount: string | number;
  payment_method: BackendPaymentMethod;
  expense_date: string;
  reference_number?: string | null;
  receipt_path?: string | null;
  notes?: string | null;
  created_by_id?: string | null;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface ExpenseSummaryApi {
  start_date?: string | null;
  end_date?: string | null;
  total_expenses: string | number;
  verified_revenue: string | number;
  net_operating_balance: string | number;
  by_category: Record<string, string | number>;
  by_month: Array<{ period: string; amount: string | number; count: number }>;
}

export interface ExpenseCreatePayload {
  category: ExpenseCategoryApi;
  description: string;
  amount: number | string;
  payment_method: BackendPaymentMethod;
  expense_date: string;
  reference_number?: string | null;
  notes?: string | null;
}

export const expenseService = {
  list: (params?: {
    page?: number;
    page_size?: number;
    search?: string;
    category?: ExpenseCategoryApi;
    start_date?: string;
    end_date?: string;
    include_archived?: boolean;
  }) => api.get<PaginatedResponse<ExpenseReadApi>>("/expenses", { query: params }),

  summary: (params?: { start_date?: string; end_date?: string }) =>
    api.get<ExpenseSummaryApi>("/expenses/summary", { query: params }),

  create: (payload: ExpenseCreatePayload) =>
    api.post<ExpenseReadApi>("/expenses", payload),

  update: (expenseId: string, payload: Partial<ExpenseCreatePayload> & { is_archived?: boolean }) =>
    api.patch<ExpenseReadApi>(`/expenses/${expenseId}`, payload),

  archive: (expenseId: string) =>
    api.delete<MessageResponse>(`/expenses/${expenseId}`),
};

