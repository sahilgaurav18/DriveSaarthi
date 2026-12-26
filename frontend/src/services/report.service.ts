import { api } from "@/lib/api-client";
import {
  DashboardSummaryResponseApi,
  ExpiringItemApi,
  InstructorUtilizationItemApi,
  RevenueReportResponseApi,
} from "@/types/api";

export const reportService = {
  getDashboardSummary: () =>
    api.get<DashboardSummaryResponseApi>("/reports/dashboard"),

  getRevenueReport: (params?: { start_date?: string; end_date?: string }) =>
    api.get<RevenueReportResponseApi>("/reports/revenue", { query: params }),

  getInstructorUtilization: () =>
    api.get<InstructorUtilizationItemApi[]>("/reports/instructors"),

  getExpiringDocuments: (params?: { within_days?: number }) =>
    api.get<ExpiringItemApi[]>("/reports/expiring", { query: params }),
};

