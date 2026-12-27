import { api } from "@/lib/api-client";
import {
  BackendNotificationCategory,
  BackendNotificationChannel,
  BackendNotificationStatus,
  NotificationReadApi,
  PaginatedResponse,
} from "@/types/api";

export const notificationService = {
  list: (params?: {
    page?: number;
    page_size?: number;
    status?: BackendNotificationStatus;
    category?: BackendNotificationCategory;
  }) => api.get<PaginatedResponse<NotificationReadApi>>("/notifications", { query: params }),

  listMine: (params?: { page?: number; page_size?: number; status?: BackendNotificationStatus }) =>
    api.get<PaginatedResponse<NotificationReadApi>>("/notifications/mine", { query: params }),

  create: (payload: {
    recipient_user_id?: string | null;
    student_id?: string | null;
    channel?: BackendNotificationChannel;
    category?: BackendNotificationCategory;
    title: string;
    message: string;
    metadata_json?: Record<string, unknown> | null;
    scheduled_for?: string | null;
  }) => api.post<NotificationReadApi>("/notifications", payload),

  markRead: (notificationId: string) =>
    api.patch<NotificationReadApi>(`/notifications/${notificationId}/read`),

  markAllRead: () =>
    api.patch<{ updated: number }>("/notifications/read-all", {}),

  markReadMine: (notificationId: string) =>
    api.patch<NotificationReadApi>(`/notifications/mine/${notificationId}/read`),

  markAllReadMine: () =>
    api.patch<{ updated: number }>("/notifications/mine/read-all", {}),
};

