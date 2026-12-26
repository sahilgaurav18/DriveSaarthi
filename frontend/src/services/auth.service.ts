import {
  AuthResponse,
  AuthUser,
  ForgotPasswordPayload,
  LoginPayload,
  OwnerSignupPayload,
  ResetPasswordPayload,
} from "@/types/auth";

/**
 * TEMPORARY MOCK AUTHENTICATION SERVICE (Frontend Only)
 * ---------------------------------------------------------------------------
 * This module simulates authentication locally so the UI can be built and
 * tested before the FastAPI backend is ready.
 *
 * When backend APIs are available, replace the mock implementations inside
 * each function with real fetch calls to `API_BASE_URL`.
 */

const STORAGE_KEY = "drivesaarthi_mock_session";
const USERS_KEY = "drivesaarthi_mock_users";

interface StoredMockUser extends AuthUser {
  password: string;
}

export const DEMO_ACCOUNTS: StoredMockUser[] = [
  {
    id: "usr-owner-1",
    fullName: "Rajesh Deshmukh",
    email: "owner@firstgear.in",
    phone: "9822000001",
    role: "owner",
    schoolName: "FirstGear Driving School",
    city: "Pune",
    password: "Password123",
  },
  {
    id: "usr-staff-1",
    fullName: "Sneha Kulkarni",
    email: "staff@firstgear.in",
    phone: "9822000002",
    role: "staff",
    schoolName: "FirstGear Driving School",
    city: "Pune",
    password: "Password123",
  },
  {
    id: "usr-instructor-1",
    fullName: "Anjali Patil",
    email: "instructor@firstgear.in",
    phone: "9822000003",
    role: "instructor",
    schoolName: "FirstGear Driving School",
    city: "Pune",
    password: "Password123",
  },
  {
    id: "usr-student-1",
    fullName: "Aarav Joshi",
    email: "student@firstgear.in",
    phone: "9822000004",
    role: "student",
    schoolName: "FirstGear Driving School",
    city: "Pune",
    password: "Password123",
  },
];

function delay(ms = 650) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getAllMockUsers(): StoredMockUser[] {
  if (typeof window === "undefined") return DEMO_ACCOUNTS;
  try {
    const raw = localStorage.getItem(USERS_KEY);
    if (!raw) return DEMO_ACCOUNTS;
    const custom: StoredMockUser[] = JSON.parse(raw);
    return [...DEMO_ACCOUNTS, ...custom];
  } catch {
    return DEMO_ACCOUNTS;
  }
}

function saveCustomMockUser(user: StoredMockUser) {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(USERS_KEY);
    const existing: StoredMockUser[] = raw ? JSON.parse(raw) : [];
    existing.push(user);
    localStorage.setItem(USERS_KEY, JSON.stringify(existing));
  } catch {
    // Ignore storage quota errors in preview mode
  }
}

function persistSession(user: AuthUser, rememberMe = true) {
  if (typeof window === "undefined") return;
  const store = rememberMe ? localStorage : sessionStorage;
  store.setItem(STORAGE_KEY, JSON.stringify(user));
}

export function getMockSession(): AuthUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ?? sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

export function clearMockSession() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(STORAGE_KEY);
  sessionStorage.removeItem(STORAGE_KEY);
}

export function getDashboardPathForRole(role: AuthUser["role"]): string {
  switch (role) {
    case "owner":
      return "/owner/dashboard";
    case "staff":
      return "/staff/dashboard";
    case "instructor":
      return "/instructor/dashboard";
    case "student":
      return "/student/dashboard";
    default:
      return "/auth/login";
  }
}

export class AuthServiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthServiceError";
  }
}

// TODO: Replace with POST `${API_BASE_URL}/auth/login`
export async function loginUser(payload: LoginPayload): Promise<AuthResponse> {
  await delay(650);
  const email = payload.email.trim().toLowerCase();
  const match = getAllMockUsers().find((u) => u.email.toLowerCase() === email);

  if (!match || match.password !== payload.password) {
    throw new AuthServiceError("Invalid email address or password.");
  }

  const { password: _password, ...safeUser } = match;
  void _password;
  persistSession(safeUser, payload.rememberMe ?? true);

  return {
    user: safeUser,
    accessToken: `mock-token-${Date.now()}`,
    message: `Welcome back, ${safeUser.fullName}!`,
  };
}

// TODO: Replace with POST `${API_BASE_URL}/auth/register-owner`
export async function registerSchoolOwner(
  payload: OwnerSignupPayload
): Promise<AuthResponse> {
  await delay(800);
  const email = payload.email.trim().toLowerCase();
  const existing = getAllMockUsers().find(
    (u) => u.email.toLowerCase() === email || u.phone === payload.phone
  );

  if (existing) {
    throw new AuthServiceError(
      "An account with this email or mobile number already exists."
    );
  }

  const newUser: StoredMockUser = {
    id: `usr-owner-${Date.now()}`,
    fullName: payload.ownerName.trim(),
    email,
    phone: payload.phone.trim(),
    role: "owner",
    schoolName: payload.schoolName.trim(),
    city: payload.city?.trim() || "Pune",
    password: payload.password,
  };

  saveCustomMockUser(newUser);
  const { password: _password, ...safeUser } = newUser;
  void _password;
  persistSession(safeUser, true);

  return {
    user: safeUser,
    accessToken: `mock-token-${Date.now()}`,
    message: `Account created for ${safeUser.schoolName}!`,
  };
}

// TODO: Replace with POST `${API_BASE_URL}/auth/forgot-password`
export async function requestPasswordReset(
  payload: ForgotPasswordPayload
): Promise<{ message: string; resetPath: string }> {
  await delay(650);
  const email = payload.email.trim().toLowerCase();
  return {
    message: `If an account exists for ${email}, a password reset link has been sent.`,
    resetPath: `/auth/reset-password?token=demo-reset-token&email=${encodeURIComponent(email)}`,
  };
}

// TODO: Replace with POST `${API_BASE_URL}/auth/reset-password`
export async function resetPassword(
  payload: ResetPasswordPayload
): Promise<{ message: string }> {
  await delay(700);
  if (!payload.token.trim()) {
    throw new AuthServiceError("Reset link is missing or expired.");
  }
  return {
    message: "Your password has been updated successfully. You can now sign in.",
  };
}

