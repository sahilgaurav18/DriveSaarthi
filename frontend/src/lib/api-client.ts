/**
 * DriveSaarthi Centralized HTTP Client (Frontend -> FastAPI Backend)
 * ---------------------------------------------------------------------------
 * Reads `NEXT_PUBLIC_API_URL` (default: http://localhost:8000/api/v1).
 * Automatically attaches:
 *   - Authorization: Bearer <access_token>
 *   - X-School-Id: <active_school_id> (for multi-school RBAC resolution)
 *
 * Handles FastAPI validation errors and performs one automatic refresh retry
 * via POST /api/v1/auth/refresh when an access token expires (401).
 */

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1"
).replace(/\/+$/, "");

export const API_ORIGIN = API_BASE_URL.replace(/\/api\/v\d+$/i, "");

const ACCESS_TOKEN_KEY = "drivesaarthi_access_token";
const REFRESH_TOKEN_KEY = "drivesaarthi_refresh_token";
const ACTIVE_SCHOOL_KEY = "drivesaarthi_active_school_id";

export class ApiError extends Error {
  status: number;
  detail: string;
  code?: string;

  constructor(status: number, detail: string, code?: string) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
    this.code = code;
  }
}

export interface StoredTokens {
  accessToken: string | null;
  refreshToken: string | null;
  schoolId: string | null;
}

function getStorage(preferLocal?: boolean): Storage | null {
  if (typeof window === "undefined") return null;
  if (preferLocal === true) return window.localStorage;
  if (preferLocal === false) return window.sessionStorage;
  return window.localStorage.getItem(ACCESS_TOKEN_KEY)
    ? window.localStorage
    : window.sessionStorage;
}

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return (
    window.localStorage.getItem(ACCESS_TOKEN_KEY) ??
    window.sessionStorage.getItem(ACCESS_TOKEN_KEY)
  );
}

export function getRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  return (
    window.localStorage.getItem(REFRESH_TOKEN_KEY) ??
    window.sessionStorage.getItem(REFRESH_TOKEN_KEY)
  );
}

export function getActiveSchoolId(): string | null {
  if (typeof window === "undefined") return null;
  return (
    window.localStorage.getItem(ACTIVE_SCHOOL_KEY) ??
    window.sessionStorage.getItem(ACTIVE_SCHOOL_KEY)
  );
}

export function setAuthTokens(params: {
  accessToken?: string | null;
  refreshToken?: string | null;
  schoolId?: string | null;
  rememberMe?: boolean;
}): void {
  if (typeof window === "undefined") return;
  const target = getStorage(params.rememberMe ?? true);
  if (!target) return;

  if (params.accessToken) {
    target.setItem(ACCESS_TOKEN_KEY, params.accessToken);
  }
  if (params.refreshToken) {
    target.setItem(REFRESH_TOKEN_KEY, params.refreshToken);
  }
  if (params.schoolId) {
    target.setItem(ACTIVE_SCHOOL_KEY, params.schoolId);
  }
}

export function setActiveSchoolId(schoolId: string): void {
  if (typeof window === "undefined") return;
  const target = getStorage();
  target?.setItem(ACTIVE_SCHOOL_KEY, schoolId);
}

export function clearActiveSchoolId(): void {
  if (typeof window === "undefined") return;
  for (const store of [window.localStorage, window.sessionStorage]) {
    store.removeItem(ACTIVE_SCHOOL_KEY);
  }
}

export function clearAuthTokens(): void {
  if (typeof window === "undefined") return;
  for (const store of [window.localStorage, window.sessionStorage]) {
    store.removeItem(ACCESS_TOKEN_KEY);
    store.removeItem(REFRESH_TOKEN_KEY);
    store.removeItem(ACTIVE_SCHOOL_KEY);
  }
}

function parseErrorDetail(body: unknown, fallback: string): { detail: string; code?: string } {
  if (!body || typeof body !== "object") return { detail: fallback };
  const record = body as { detail?: unknown; code?: string };

  if (typeof record.detail === "string") {
    return { detail: record.detail, code: record.code };
  }
  if (Array.isArray(record.detail) && record.detail.length > 0) {
    const first = record.detail[0] as { loc?: unknown[]; msg?: string };
    const field =
      Array.isArray(first.loc) && first.loc.length > 1
        ? String(first.loc[first.loc.length - 1])
        : "";
    const msg = first.msg || fallback;
    return { detail: field ? `${field}: ${msg}` : msg, code: record.code };
  }
  return { detail: fallback, code: record.code };
}

let refreshPromise: Promise<string | null> | null = null;

async function attemptTokenRefresh(): Promise<string | null> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;

  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refresh_token: refreshToken }),
        });
        if (!res.ok) {
          clearAuthTokens();
          return null;
        }
        const data = (await res.json()) as {
          access_token?: string | null;
          refresh_token?: string | null;
        };
        if (!data.access_token) {
          clearAuthTokens();
          return null;
        }
        const rememberMe =
          typeof window !== "undefined" &&
          Boolean(window.localStorage.getItem(REFRESH_TOKEN_KEY));
        setAuthTokens({
          accessToken: data.access_token,
          refreshToken: data.refresh_token ?? refreshToken,
          rememberMe,
        });
        return data.access_token;
      } catch {
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }

  return refreshPromise;
}

export interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  query?: Record<string, string | number | boolean | null | undefined>;
  skipAuth?: boolean;
  skipSchoolHeader?: boolean;
  schoolId?: string;
}

function buildUrl(
  path: string,
  query?: RequestOptions["query"]
): string {
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  const url = new URL(`${API_BASE_URL}${cleanPath}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }
  }
  return url.toString();
}

const inFlightGets = new Map<string, Promise<unknown>>();
let cachedHealth: { data: BackendHealthStatus; ts: number } | null = null;
let inFlightHealth: Promise<BackendHealthStatus> | null = null;
const HEALTH_CACHE_TTL_MS = 60_000;

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
  isRetry = false
): Promise<T> {
  const {
    body,
    query,
    skipAuth = false,
    skipSchoolHeader = false,
    schoolId,
    headers: customHeaders,
    ...rest
  } = options;

  const headers = new Headers(customHeaders);
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;

  if (body !== undefined && !isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (!skipAuth) {
    const token = getAccessToken();
    if (token && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  const effectiveSchoolId = schoolId ?? getActiveSchoolId();
  if (!skipSchoolHeader && effectiveSchoolId && !headers.has("X-School-Id")) {
    headers.set("X-School-Id", effectiveSchoolId);
  }

  const method = (rest.method ?? "GET").toUpperCase();
  const fullUrl = buildUrl(path, query);
  const canDedupe = method === "GET" && body === undefined && !rest.signal && !isRetry;
  const dedupeKey = canDedupe
    ? `${fullUrl}|${headers.get("Authorization") ?? ""}|${headers.get("X-School-Id") ?? ""}`
    : "";

  if (canDedupe) {
    const existing = inFlightGets.get(dedupeKey);
    if (existing) return existing as Promise<T>;
  }

  const execute = async (): Promise<T> => {
    let response: Response;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20000);
    try {
      response = await fetch(fullUrl, {
        ...rest,
        signal: rest.signal ?? controller.signal,
        headers,
        body:
          body === undefined
            ? undefined
            : isFormData
            ? (body as FormData)
            : JSON.stringify(body),
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        throw new ApiError(408, "Request timed out. Please check your connection and try again.");
      }
      throw new ApiError(
        0,
        `Unable to reach the DriveSaarthi API at ${API_BASE_URL}. Confirm the FastAPI server is running.`
      );
    } finally {
      clearTimeout(timeoutId);
    }

    // Attempt one silent refresh on 401 for non-auth routes.
    const isAuthEndpoint =
      path.startsWith("/auth/login") ||
      path.startsWith("/auth/refresh") ||
      path.startsWith("/auth/register");

    if (response.status === 401 && !skipAuth && !isRetry && !isAuthEndpoint) {
      const newToken = await attemptTokenRefresh();
      if (newToken) {
        return apiRequest<T>(path, options, true);
      }
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const contentType = response.headers.get("content-type") ?? "";
    const parsedBody = contentType.includes("application/json")
      ? await response.json().catch(() => null)
      : await response.text().catch(() => null);

    if (!response.ok) {
      const { detail, code } = parseErrorDetail(
        parsedBody,
        response.statusText || `Request failed (${response.status})`
      );
      throw new ApiError(response.status, detail, code);
    }

    return parsedBody as T;
  };

  if (!canDedupe) {
    return execute();
  }

  const promise = execute().finally(() => {
    inFlightGets.delete(dedupeKey);
  });
  inFlightGets.set(dedupeKey, promise);
  return promise;
}

export const api = {
  get: <T>(path: string, options?: Omit<RequestOptions, "method" | "body">) =>
    apiRequest<T>(path, { ...options, method: "GET" }),
  post: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, "method" | "body">) =>
    apiRequest<T>(path, { ...options, method: "POST", body }),
  patch: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, "method" | "body">) =>
    apiRequest<T>(path, { ...options, method: "PATCH", body }),
  delete: <T>(path: string, options?: Omit<RequestOptions, "method">) =>
    apiRequest<T>(path, { ...options, method: "DELETE" }),
};

export interface BackendHealthStatus {
  apiOk: boolean;
  dbOk: boolean;
  service?: string;
  version?: string;
  environment?: string;
  dbMessage?: string;
  apiBaseUrl: string;
}

export async function checkBackendHealth(force = false): Promise<BackendHealthStatus> {
  if (!force && cachedHealth && Date.now() - cachedHealth.ts < HEALTH_CACHE_TTL_MS) {
    return cachedHealth.data;
  }
  if (!force && inFlightHealth) {
    return inFlightHealth;
  }

  inFlightHealth = (async () => {
    const result: BackendHealthStatus = {
      apiOk: false,
      dbOk: false,
      apiBaseUrl: API_BASE_URL,
    };

    try {
      const res = await fetch(`${API_ORIGIN}/health`, { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          status?: string;
          service?: string;
          version?: string;
          environment?: string;
        };
        result.apiOk = data.status === "ok";
        result.service = data.service;
        result.version = data.version;
        result.environment = data.environment;
      }
    } catch {
      return result;
    }

    if (result.apiOk) {
      try {
        const dbRes = await fetch(`${API_ORIGIN}/health/db`, { cache: "no-store" });
        const dbData = (await dbRes.json().catch(() => null)) as {
          status?: string;
          database?: string;
        } | null;
        result.dbOk = dbRes.ok && dbData?.status === "ok";
        result.dbMessage = dbData?.database;
      } catch {
        result.dbOk = false;
        result.dbMessage = "Database health endpoint unreachable.";
      }
    }

    cachedHealth = { data: result, ts: Date.now() };
    return result;
  })().finally(() => {
    inFlightHealth = null;
  });

  return inFlightHealth;
}

