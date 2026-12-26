import { api } from "@/lib/api-client";
import {
  BackendInvoiceStatus,
  BackendPaymentMethod,
  BackendPaymentStatus,
  InvoiceReadApi,
  PaginatedResponse,
  PaymentReadApi,
} from "@/types/api";

export interface InvoiceCreatePayload {
  student_id: string;
  enrollment_id?: string | null;
  invoice_number?: string | null;
  subtotal: number | string;
  discount_amount?: number | string;
  tax_amount?: number | string;
  due_date?: string | null;
  notes?: string | null;
}

export interface PaymentCreatePayload {
  student_id: string;
  invoice_id?: string | null;
  receipt_number?: string | null;
  idempotency_key?: string | null;
  amount?: number | string;
  base_amount?: number | string;
  discount_amount?: number | string;
  gst_rate?: number | string;
  govt_fee?: number | string;
  is_interstate?: boolean;
  currency?: string;
  method?: BackendPaymentMethod;
  status?: BackendPaymentStatus;
  transaction_reference?: string | null;
  paid_at?: string | null;
  notes?: string | null;
}

export const paymentService = {
  listInvoices: (params?: {
    page?: number;
    page_size?: number;
    student_id?: string;
    status?: BackendInvoiceStatus;
  }) => api.get<PaginatedResponse<InvoiceReadApi>>("/payments/invoices", { query: params }),

  createInvoice: (payload: InvoiceCreatePayload) =>
    api.post<InvoiceReadApi>("/payments/invoices", payload),

  updateInvoice: (
    invoiceId: string,
    payload: {
      discount_amount?: number | string;
      tax_amount?: number | string;
      due_date?: string | null;
      status?: BackendInvoiceStatus;
      notes?: string | null;
    }
  ) => api.patch<InvoiceReadApi>(`/payments/invoices/${invoiceId}`, payload),

  listPayments: (params?: {
    page?: number;
    page_size?: number;
    student_id?: string;
    invoice_id?: string;
    method?: BackendPaymentMethod;
    status?: BackendPaymentStatus;
  }) => api.get<PaginatedResponse<PaymentReadApi>>("/payments", { query: params }),

  getPayment: (paymentId: string) =>
    api.get<PaymentReadApi>(`/payments/${paymentId}`),

  recordPayment: (payload: PaymentCreatePayload, idempotencyKey?: string) =>
    api.post<PaymentReadApi>("/payments", payload, {
      headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
    }),

  calculateFees: (payload: {
    base_fee: number | string;
    discount_amount?: number | string;
    gst_rate?: number | string;
    govt_fee?: number | string;
    is_interstate?: boolean;
    paid_amount?: number | string;
  }) =>
    api.post<{
      base_fee: string;
      discount_amount: string;
      taxable_amount: string;
      gst_rate: string;
      is_interstate: boolean;
      cgst_amount: string;
      sgst_amount: string;
      igst_amount: string;
      total_tax: string;
      govt_fee: string;
      total_payable: string;
      paid_amount: string;
      outstanding_amount: string;
    }>("/payments/calculate", payload),

  listAdjustments: (paymentId: string) =>
    api.get<Array<{
      id: string;
      payment_id: string;
      adjustment_type: "refund" | "reversal" | "correction";
      amount: string;
      reason: string;
      reference_number?: string | null;
      created_at: string;
    }>>(`/payments/${paymentId}/adjustments`),

  createAdjustment: (
    paymentId: string,
    payload: {
      adjustment_type: "refund" | "reversal" | "correction";
      amount: number | string;
      reason: string;
      reference_number?: string | null;
    }
  ) =>
    api.post<{
      id: string;
      payment_id: string;
      adjustment_type: "refund" | "reversal" | "correction";
      amount: string;
      reason: string;
      reference_number?: string | null;
      created_at: string;
    }>(`/payments/${paymentId}/adjustments`, payload),
};

