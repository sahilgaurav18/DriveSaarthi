import { api } from "@/lib/api-client";
import {
  BackendSkillStatus,
  LessonProgressReadApi,
  StudentProgressSummaryApi,
} from "@/types/api";

export interface ProgressCreatePayload {
  student_id: string;
  enrollment_id?: string | null;
  booking_id?: string | null;
  instructor_id?: string | null;
  skill_area: string;
  score?: number;
  status?: BackendSkillStatus;
  strengths?: string | null;
  areas_to_improve?: string | null;
  instructor_remarks?: string | null;
  evaluated_at?: string | null;
}

export const progressService = {
  getStudentSummary: (studentId: string, enrollmentId?: string) =>
    api.get<StudentProgressSummaryApi>(`/progress/students/${studentId}`, {
      query: { enrollment_id: enrollmentId },
    }),

  createEvaluation: (payload: ProgressCreatePayload) =>
    api.post<LessonProgressReadApi>("/progress", payload),

  updateEvaluation: (
    progressId: string,
    payload: {
      skill_area?: string;
      score?: number;
      status?: BackendSkillStatus;
      strengths?: string | null;
      areas_to_improve?: string | null;
      instructor_remarks?: string | null;
    }
  ) => api.patch<LessonProgressReadApi>(`/progress/${progressId}`, payload),
};

