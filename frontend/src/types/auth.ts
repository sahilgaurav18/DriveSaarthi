import { BackendUserRole } from "@/types/api";

export type UserRole = "owner" | "staff" | "instructor" | "student";

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  avatarUrl?: string | null;
  role: UserRole;
  backendRole?: BackendUserRole;
  hasActiveSchoolMembership?: boolean;
  schoolName: string;
  city?: string;
  isSuperAdmin?: boolean;
}

export interface LoginPayload {
  email: string;
  password: string;
  rememberMe?: boolean;
}

export interface OwnerSignupPayload {
  schoolName: string;
  ownerName: string;
  email: string;
  phone: string;
  address: string;
  city?: string;
  password: string;
}

export interface ForgotPasswordPayload {
  email: string;
}

export interface ResetPasswordPayload {
  token: string;
  password: string;
}

export interface AuthResponse {
  user: AuthUser;
  accessToken: string | null;
  emailConfirmationRequired?: boolean;
  message: string;
}
