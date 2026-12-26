export type UserRole = "owner" | "staff" | "instructor" | "student";

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  schoolName: string;
  city?: string;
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
  accessToken: string;
  message: string;
}

