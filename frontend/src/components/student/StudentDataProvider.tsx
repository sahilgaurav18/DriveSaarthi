"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AUTH_SESSION_UPDATED_EVENT,
  fetchCurrentUser,
  getStoredSession,
} from "@/services/auth.service";
import { notificationService } from "@/services/notification.service";
import { studentService } from "@/services/student.service";
import { AuthUser } from "@/types/auth";
import {
  NotificationReadApi,
  StudentPortalOverviewApi,
  StudentReadApi,
} from "@/types/api";
import { ApiError } from "@/lib/api-client";

interface StudentDataContextValue {
  user: AuthUser | null;
  authLoading: boolean;
  overview: StudentPortalOverviewApi | null;
  admissions: StudentReadApi[];
  preAdmissionNotifications: NotificationReadApi[];
  unreadCount: number;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  hasActiveMembership: boolean;
  lastSyncedAt: Date | null;
  refresh: () => Promise<void>;
}

const StudentDataContext = createContext<StudentDataContextValue | null>(null);

export function StudentDataProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [overview, setOverview] = useState<StudentPortalOverviewApi | null>(null);
  const [admissions, setAdmissions] = useState<StudentReadApi[]>([]);
  const [preAdmissionNotifications, setPreAdmissionNotifications] = useState<
    NotificationReadApi[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const inFlightRef = useRef<Promise<void> | null>(null);
  const lastFocusSyncRef = useRef<number>(0);

  const loadData = useCallback(async (opts?: { silent?: boolean }) => {
    if (inFlightRef.current) return inFlightRef.current;
    const job = (async () => {
      if (opts?.silent) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const verified = await fetchCurrentUser();
        setUser(verified);
        setAuthLoading(false);

        if (!verified) {
          setOverview(null);
          setAdmissions([]);
          setPreAdmissionNotifications([]);
          return;
        }

        if (verified.role === "student" && verified.hasActiveSchoolMembership) {
          try {
            const ov = await studentService.getOverview();
            setOverview(ov);
            setAdmissions([]);
            setPreAdmissionNotifications([]);
            setLastSyncedAt(new Date());
          } catch (err) {
            if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
              // Student account may be mid-admission transition
              setOverview(null);
              const [admRes, notifRes] = await Promise.allSettled([
                studentService.listMyAdmissions(),
                notificationService.listMine({ page_size: 30 }),
              ]);
              setAdmissions(admRes.status === "fulfilled" ? admRes.value : []);
              setPreAdmissionNotifications(
                notifRes.status === "fulfilled" ? notifRes.value.items : []
              );
              setLastSyncedAt(new Date());
            } else {
              throw err;
            }
          }
        } else {
          setOverview(null);
          const [admRes, notifRes] = await Promise.allSettled([
            studentService.listMyAdmissions(),
            notificationService.listMine({ page_size: 30 }),
          ]);
          setAdmissions(admRes.status === "fulfilled" ? admRes.value : []);
          setPreAdmissionNotifications(
            notifRes.status === "fulfilled" ? notifRes.value.items : []
          );
          setLastSyncedAt(new Date());
        }
      } catch (err) {
        setAuthLoading(false);
        setUser((prev) => prev ?? getStoredSession());
        setError(
          err instanceof Error
            ? err.message
            : "Could not sync student data from the backend."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
        inFlightRef.current = null;
      }
    })();

    inFlightRef.current = job;
    return job;
  }, []);

  useEffect(() => {
    void loadData();

    const onAuthUpdated = () => {
      void loadData({ silent: true });
    };
    const onFocus = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastFocusSyncRef.current < 20_000) return;
      lastFocusSyncRef.current = Date.now();
      void loadData({ silent: true });
    };
    window.addEventListener(AUTH_SESSION_UPDATED_EVENT, onAuthUpdated);
    window.addEventListener("storage", onAuthUpdated);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadData({ silent: true });
      }
    }, 60_000);

    return () => {
      window.removeEventListener(AUTH_SESSION_UPDATED_EVENT, onAuthUpdated);
      window.removeEventListener("storage", onAuthUpdated);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
      window.clearInterval(interval);
    };
  }, [loadData]);

  const refresh = useCallback(async () => {
    await loadData({ silent: true });
  }, [loadData]);

  const hasActiveMembership = Boolean(
    user?.role === "student" && user.hasActiveSchoolMembership && overview
  );

  const unreadCount = useMemo(() => {
    if (overview) return overview.stats.unread_notifications;
    return preAdmissionNotifications.filter((n) => n.status !== "read").length;
  }, [overview, preAdmissionNotifications]);

  const value = useMemo<StudentDataContextValue>(
    () => ({
      user,
      authLoading,
      overview,
      admissions,
      preAdmissionNotifications,
      unreadCount,
      loading,
      refreshing,
      error,
      hasActiveMembership,
      lastSyncedAt,
      refresh,
    }),
    [
      user,
      authLoading,
      overview,
      admissions,
      preAdmissionNotifications,
      unreadCount,
      loading,
      refreshing,
      error,
      hasActiveMembership,
      lastSyncedAt,
      refresh,
    ]
  );

  return (
    <StudentDataContext.Provider value={value}>
      {children}
    </StudentDataContext.Provider>
  );
}

export function useStudentData() {
  const ctx = useContext(StudentDataContext);
  if (!ctx) {
    throw new Error("useStudentData must be used inside StudentDataProvider.");
  }
  return ctx;
}
