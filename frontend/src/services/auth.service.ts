import {
  api,
  ApiError,
  clearActiveSchoolId,
  clearAuthTokens,
  getAccessToken,
  getRefreshToken,
  setActiveSchoolId,
  setAuthTokens,
} from "@/lib/api-client";
import {
  BackendAuthTokenResponse,
  BackendCurrentUserResponse,
  BackendUserRead,
  BackendUserRole,
  MessageResponse,
  SchoolMembershipSummary,
} from "@/types/api";
import {
  AuthResponse,
  AuthUser,
  ForgotPasswordPayload,
  LoginPayload,
  OwnerSignupPayload,
  ResetPasswordPayload,
  UserRole,
} from "@/types/auth";

/**
 * DriveSaarthi Authentication Service (Connected to FastAPI `/api/v1/auth/*`)
 * ---------------------------------------------------------------------------
 * Authenticates directly against the FastAPI + Supabase Auth backend.
 * Stores JWT access/refresh tokens, active school ID, and safe AuthUser
 * profile metadata (never plaintext passwords).
 *
 * Legacy export names (`getMockSession`, `clearMockSession`) are retained as
 * thin aliases so existing layouts continue to compile without breaking changes.
 */

const STORAGE_KEY = "drivesaarthi_mock_session";
const MEMBERSHIPS_KEY = "drivesaarthi_memberships";
const OWNER_CACHE_KEY = "drivesaarthi_owner_state_v3";
export const AUTH_SESSION_UPDATED_EVENT = "drivesaarthi:auth-updated";

function emitAuthSessionUpdated(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(AUTH_SESSION_UPDATED_EVENT));
}

export function getUserInitials(
  fullName?: string | null,
  email?: string | null
): string {
  const cleanName = (fullName ?? "").trim();
  if (cleanName) {
    const parts = cleanName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
    }
    return cleanName.slice(0, 2).toUpperCase();
  }
  const cleanEmail = (email ?? "").trim();
  if (cleanEmail) {
    return cleanEmail.slice(0, 2).toUpperCase();
  }
  return "?";
}

export function getRoleDisplayLabel(
  user: Pick<
    AuthUser,
    "role" | "backendRole" | "isSuperAdmin" | "hasActiveSchoolMembership"
  >
): string {
  if (user.isSuperAdmin || user.backendRole === "super_admin") {
    return "Super Admin";
  }
  if (user.hasActiveSchoolMembership === false) {
    return "Setup Pending";
  }
  switch (user.backendRole ?? user.role) {
    case "school_owner":
    case "owner":
      return "School Owner";
    case "staff":
      return "Staff";
    case "instructor":
      return "Instructor";
    case "student":
      return "Student";
    default:
      return "User";
  }
}

export class AuthServiceError extends Error {
  status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "AuthServiceError";
    this.status = status;
  }
}

export function mapBackendRoleToFrontend(
  role: BackendUserRole | undefined,
  isSuperAdmin = false
): UserRole {
  if (isSuperAdmin || role === "super_admin" || role === "school_owner") {
    return "owner";
  }
  if (role === "staff" || role === "instructor" || role === "student") {
    return role;
  }
  // Users who registered without a school membership yet land on owner setup/dashboard.
  return "owner";
}

function toAuthUser(
  user: BackendUserRead,
  memberships: SchoolMembershipSummary[]
): { authUser: AuthUser; activeSchoolId: string | null } {
  const activeMembership = memberships.find((m) => m.is_active) ?? null;
  const backendRole = activeMembership?.role ?? user.registration_role ?? undefined;
  const authUser: AuthUser = {
    id: user.id,
    fullName: user.full_name,
    email: user.email,
    phone: user.phone ?? "",
    avatarUrl: user.avatar_url ?? null,
    role: mapBackendRoleToFrontend(backendRole, user.is_super_admin),
    backendRole: user.is_super_admin ? "super_admin" : backendRole,
    hasActiveSchoolMembership: Boolean(activeMembership),
    schoolName: activeMembership?.school_name ?? "",
    isSuperAdmin: user.is_super_admin,
  };
  return { authUser, activeSchoolId: activeMembership?.school_id ?? null };
}

function persistSession(
  user: AuthUser,
  memberships: SchoolMembershipSummary[],
  rememberMe = true
): void {
  if (typeof window === "undefined") return;
  const store = rememberMe ? window.localStorage : window.sessionStorage;
  const otherStore = rememberMe ? window.sessionStorage : window.localStorage;
  otherStore.removeItem(STORAGE_KEY);
  otherStore.removeItem(MEMBERSHIPS_KEY);
  store.setItem(STORAGE_KEY, JSON.stringify(user));
  store.setItem(MEMBERSHIPS_KEY, JSON.stringify(memberships));
  emitAuthSessionUpdated();
}

export function getStoredSession(): AuthUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ??
      window.sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

export function getStoredMemberships(): SchoolMembershipSummary[] {
  if (typeof window === "undefined") return [];
  try {
    const raw =
      window.localStorage.getItem(MEMBERSHIPS_KEY) ??
      window.sessionStorage.getItem(MEMBERSHIPS_KEY);
    return raw ? (JSON.parse(raw) as SchoolMembershipSummary[]) : [];
  } catch {
    return [];
  }
}

export function hasActiveSchoolMembership(): boolean {
  return getStoredMemberships().some((m) => m.is_active);
}

let currentUserCache: { token: string; user: AuthUser; ts: number } | null = null;
let inFlightCurrentUser: Promise<AuthUser | null> | null = null;
const CURRENT_USER_CACHE_TTL_MS = 15_000;

export function clearStoredSession(): void {
  currentUserCache = null;
  inFlightCurrentUser = null;
  if (typeof window === "undefined") return;
  for (const store of [window.localStorage, window.sessionStorage]) {
    store.removeItem(STORAGE_KEY);
    store.removeItem(MEMBERSHIPS_KEY);
    store.removeItem(OWNER_CACHE_KEY);
  }
  clearAuthTokens();
  emitAuthSessionUpdated();
}

// Backward-compatible aliases used by existing layouts & headers.
export const getMockSession = getStoredSession;
export const clearMockSession = clearStoredSession;

export function getDashboardPathForRole(role: UserRole): string {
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

function toAuthError(err: unknown, fallback: string): AuthServiceError {
  if (err instanceof AuthServiceError) return err;
  if (err instanceof ApiError) return new AuthServiceError(err.detail, err.status);
  return new AuthServiceError(fallback);
}

/** POST /api/v1/auth/login */
export async function loginUser(
  payload: LoginPayload,
  expectedRole?: UserRole
): Promise<AuthResponse> {
  try {
    const res = await api.post<BackendAuthTokenResponse>(
      "/auth/login",
      {
        email: payload.email.trim().toLowerCase(),
        password: payload.password,
      },
      { skipAuth: true, skipSchoolHeader: true }
    );

    if (!res.access_token) {
      throw new AuthServiceError(
        "Email verification is required before signing in."
      );
    }

    const { authUser, activeSchoolId } = toAuthUser(res.user, res.memberships);
    if (expectedRole && authUser.role !== expectedRole) {
      throw new AuthServiceError(
        "This account does not have an approved student portal profile."
      );
    }
    const rememberMe = payload.rememberMe ?? true;

    clearStoredSession();
    setAuthTokens({
      accessToken: res.access_token,
      refreshToken: res.refresh_token,
      schoolId: activeSchoolId,
      rememberMe,
    });
    persistSession(authUser, res.memberships, rememberMe);

    return {
      user: authUser,
      accessToken: res.access_token,
      message: `Welcome back, ${authUser.fullName}!`,
    };
  } catch (err) {
    throw toAuthError(err, "Unable to sign in right now. Please try again.");
  }
}

/** POST /api/v1/auth/register-student (no school membership until staff approval) */
export async function registerStudent(payload: {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  termsAccepted: boolean;
}): Promise<{ message: string; emailConfirmationRequired: boolean }> {
  try {
    await api.post<BackendAuthTokenResponse>(
      "/auth/register-student",
      {
        full_name: payload.fullName.trim(),
        email: payload.email.trim().toLowerCase(),
        phone: payload.phone.trim(),
        password: payload.password,
        terms_accepted: payload.termsAccepted,
      },
      { skipAuth: true, skipSchoolHeader: true }
    );
    return {
      message:
        "Account created. Check your email to verify it. An existing admission can link after verification; student services open after school approval.",
      emailConfirmationRequired: true,
    };
  } catch (err) {
    throw toAuthError(err, "Unable to create the student account. Please try again.");
  }
}

/** POST /api/v1/auth/register-owner (atomic owner + school + school_owner membership) */
export async function registerSchoolOwner(
  payload: OwnerSignupPayload
): Promise<AuthResponse> {
  try {
    const res = await api.post<BackendAuthTokenResponse>(
      "/auth/register-owner",
      {
        owner_name: payload.ownerName.trim(),
        school_name: payload.schoolName.trim(),
        email: payload.email.trim().toLowerCase(),
        phone: payload.phone.trim(),
        address: payload.address.trim(),
        city: payload.city?.trim() || undefined,
        password: payload.password,
      },
      { skipAuth: true, skipSchoolHeader: true }
    );

    const { authUser, activeSchoolId } = toAuthUser(res.user, res.memberships);

    if (!res.access_token || res.email_confirmation_required) {
      return {
        user: authUser,
        accessToken: null,
        emailConfirmationRequired: true,
        message: `Account and school created for ${authUser.schoolName}. Please verify your email address before signing in.`,
      };
    }

    clearStoredSession();
    setAuthTokens({
      accessToken: res.access_token,
      refreshToken: res.refresh_token,
      schoolId: activeSchoolId,
      rememberMe: true,
    });
    persistSession(authUser, res.memberships, true);

    return {
      user: authUser,
      accessToken: res.access_token,
      emailConfirmationRequired: false,
      message: `Account and school created for ${authUser.schoolName}!`,
    };
  } catch (err) {
    throw toAuthError(err, "Unable to complete registration. Please try again.");
  }
}

/** GET /api/v1/auth/me (deduped + short 15s TTL cache to avoid repeated round-trips on navigation) */
export async function fetchCurrentUser(force = false): Promise<AuthUser | null> {
  const token = getAccessToken();
  if (!token) {
    currentUserCache = null;
    return null;
  }

  if (
    !force &&
    currentUserCache &&
    currentUserCache.token === token &&
    Date.now() - currentUserCache.ts < CURRENT_USER_CACHE_TTL_MS
  ) {
    return currentUserCache.user;
  }

  if (!force && inFlightCurrentUser) {
    return inFlightCurrentUser;
  }

  const promise = (async () => {
    try {
      const me = await api.get<BackendCurrentUserResponse>("/auth/me");
      const { authUser, activeSchoolId } = toAuthUser(me.user, me.memberships);
      if (activeSchoolId) {
        setActiveSchoolId(activeSchoolId);
      } else {
        clearActiveSchoolId();
      }
      const rememberMe =
        typeof window !== "undefined" &&
        Boolean(window.localStorage.getItem(STORAGE_KEY));
      persistSession(authUser, me.memberships, rememberMe);
      currentUserCache = { token, user: authUser, ts: Date.now() };
      return authUser;
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        clearStoredSession();
        return null;
      }
      throw toAuthError(err, "Failed to verify active session.");
    } finally {
      inFlightCurrentUser = null;
    }
  })();

  inFlightCurrentUser = promise;
  return promise;
}

/** PATCH /api/v1/auth/me (refreshes local session immediately after saving) */
export async function updateCurrentUserProfile(payload: {
  full_name?: string;
  phone?: string;
  avatar_url?: string | null;
}): Promise<BackendUserRead> {
  try {
    const updated = await api.patch<BackendUserRead>("/auth/me", payload);
    try {
      await fetchCurrentUser(true);
    } catch {
      // Best-effort session refresh; keep server update success.
    }
    return updated;
  } catch (err) {
    throw toAuthError(err, "Failed to update profile.");
  }
}

/** POST /api/v1/auth/refresh */
export async function refreshSession(): Promise<AuthResponse | null> {
  const rt = getRefreshToken();
  if (!rt) return null;

  try {
    const res = await api.post<BackendAuthTokenResponse>(
      "/auth/refresh",
      { refresh_token: rt },
      { skipAuth: true, skipSchoolHeader: true }
    );
    if (!res.access_token) return null;
    const { authUser, activeSchoolId } = toAuthUser(res.user, res.memberships);
    const rememberMe =
      typeof window !== "undefined" &&
      Boolean(window.localStorage.getItem(STORAGE_KEY));
    setAuthTokens({
      accessToken: res.access_token,
      refreshToken: res.refresh_token ?? rt,
      schoolId: activeSchoolId,
      rememberMe,
    });
    persistSession(authUser, res.memberships, rememberMe);
    return {
      user: authUser,
      accessToken: res.access_token,
      message: "Session refreshed.",
    };
  } catch {
    clearStoredSession();
    return null;
  }
}

/** POST /api/v1/auth/logout (always clears local session & tokens) */
export async function logoutUser(): Promise<void> {
  const token = getAccessToken();
  try {
    if (token) {
      await api.post<MessageResponse>("/auth/logout");
    }
  } catch {
    // Always proceed with local cleanup even if backend revocation fails or is unreachable.
  } finally {
    clearStoredSession();
  }
}

/** POST /api/v1/auth/forgot-password (Supabase Auth recovery email) */
export async function resendEmailVerification(
  email: string
): Promise<{ message: string }> {
  try {
    const redirectTo =
      typeof window !== "undefined"
        ? `${window.location.origin}/auth/login`
        : undefined;
    const res = await api.post<MessageResponse>(
      "/auth/resend-verification",
      { email: email.trim().toLowerCase(), redirect_to: redirectTo },
      { skipAuth: true, skipSchoolHeader: true }
    );
    return { message: res.message };
  } catch (err) {
    throw toAuthError(err, "Unable to resend verification email.");
  }
}

export async function requestPasswordReset(
  payload: ForgotPasswordPayload
): Promise<{ message: string }> {
  try {
    const redirectTo =
      typeof window !== "undefined"
        ? `${window.location.origin}/auth/reset-password`
        : undefined;
    const res = await api.post<MessageResponse>(
      "/auth/forgot-password",
      {
        email: payload.email.trim().toLowerCase(),
        redirect_to: redirectTo,
      },
      { skipAuth: true, skipSchoolHeader: true }
    );
    return { message: res.message };
  } catch (err) {
    throw toAuthError(err, "Unable to send password reset link right now.");
  }
}

/** POST /api/v1/auth/change-password */
export async function changePassword(payload: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ message: string }> {
  try {
    const res = await api.post<MessageResponse>("/auth/change-password", {
      current_password: payload.currentPassword,
      new_password: payload.newPassword,
    });
    return { message: res.message };
  } catch (err) {
    throw toAuthError(err, "Unable to update password right now.");
  }
}

export async function resetPassword(
  payload: ResetPasswordPayload
): Promise<{ message: string }> {
  try {
    const res = await api.post<MessageResponse>(
      "/auth/reset-password",
      {
        recovery_token: payload.token,
        new_password: payload.password,
      },
      { skipAuth: true, skipSchoolHeader: true }
    );
    return { message: res.message };
  } catch (err) {
    throw toAuthError(err, "Recovery link is invalid or expired. Please request a new reset link.");
  }
}
