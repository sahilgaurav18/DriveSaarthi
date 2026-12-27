import { api } from "@/lib/api-client";
import {
  BackendVehicleCategory,
  CourseReadApi,
  MessageResponse,
  PaginatedResponse,
  PublicCourseOptionApi,
} from "@/types/api";

export interface CourseCreatePayload {
  name: string;
  code: string;
  description?: string | null;
  vehicle_category?: BackendVehicleCategory;
  duration_days?: number;
  total_lessons?: number;
  lesson_duration_minutes?: number;
  base_fee?: number | string;
  includes_licence_assistance?: boolean;
  syllabus?: Array<Record<string, unknown>> | null;
  is_active?: boolean;
}

export const courseService = {
  listPublicBySchool: (schoolId: string) =>
    api.get<PublicCourseOptionApi[]>(`/public/schools/${schoolId}/courses`, {
      skipAuth: true,
      skipSchoolHeader: true,
    }),

  list: (params?: {
    page?: number;
    page_size?: number;
    is_active?: boolean;
    vehicle_category?: BackendVehicleCategory;
  }) => api.get<PaginatedResponse<CourseReadApi>>("/courses", { query: params }),

  get: (courseId: string) => api.get<CourseReadApi>(`/courses/${courseId}`),

  create: (payload: CourseCreatePayload) =>
    api.post<CourseReadApi>("/courses", payload),

  update: (courseId: string, payload: Partial<CourseCreatePayload>) =>
    api.patch<CourseReadApi>(`/courses/${courseId}`, payload),

  remove: (courseId: string) =>
    api.delete<MessageResponse>(`/courses/${courseId}`),
};

