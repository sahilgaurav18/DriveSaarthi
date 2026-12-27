"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import { ChevronRight, Loader2, LogOut, Menu, X } from "lucide-react";
import { OwnerStoreProvider, useOwnerStore } from "@/components/owner/OwnerStoreProvider";
import { QuickActionModals } from "@/components/owner/QuickActionModals";
import { ToastStack } from "@/components/owner/ToastStack";
import { UserProfileMenu } from "@/components/shared/UserProfileMenu";
import {
  AUTH_SESSION_UPDATED_EVENT,
  logoutUser,
  fetchCurrentUser,
  getDashboardPathForRole,
  getMockSession,
  getStoredSession,
} from "@/services/auth.service";
import { getAccessToken } from "@/lib/api-client";
import { AuthUser } from "@/types/auth";

export interface RoleNavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface RoleShellProps {
  allowedRole: AuthUser["role"];
  roleLabel: string;
  navItems: RoleNavItem[];
  accentBadgeCls?: string;
  children: React.ReactNode;
}

function RoleShellInner({
  roleLabel,
  navItems,
  accentBadgeCls = "bg-indigo-50 text-indigo-700",
  user,
  children,
}: Omit<RoleShellProps, "allowedRole"> & { user: AuthUser }) {
  const pathname = usePathname();
  const router = useRouter();
  const { settings } = useOwnerStore();
  const [mobileOpen, setMobileOpen] = useState(false);
  const visibleNavItems =
    user.role === "student" && !user.hasActiveSchoolMembership
      ? navItems.filter((item) =>
          ["/student/dashboard", "/student/profile", "/student/support", "/student/notifications"].includes(item.href)
        )
      : navItems;

  const activeItem =
    visibleNavItems.find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`)) ??
    visibleNavItems[0];

  const handleSignOut = async () => {
    await logoutUser();
    router.replace("/auth/login");
  };

  const renderNav = (onClick?: () => void) => (
    <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
      {visibleNavItems.map((item) => {
        const Icon = item.icon;
        const active = activeItem?.href === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onClick}
            className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] transition-colors ${
              active
                ? "bg-indigo-50 font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-100"
                : "font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <Icon className={`h-4 w-4 shrink-0 ${active ? "text-indigo-600" : "text-slate-400"}`} />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen w-full overflow-x-hidden bg-[#F6F7F9] text-slate-900">
      {/* Desktop sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white print:hidden lg:flex">
        <div className="flex h-14 items-center border-b border-slate-200 px-4">
          <Link href={visibleNavItems[0]?.href ?? "/"} className="flex items-center gap-2">
            {settings.logoDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={settings.logoDataUrl} alt={settings.schoolName} className="h-8 w-auto object-contain" />
            ) : (
              <Image
                src="/logos/drivesaarthi-logo.png"
                alt="DriveSaarthi"
                width={150}
                height={38}
                priority
                className="h-8 w-auto object-contain"
              />
            )}
          </Link>
        </div>
        <div className="border-b border-slate-100 px-4 py-2.5">
          <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${accentBadgeCls}`}>
            {roleLabel} Portal
          </span>
        </div>
        {renderNav()}
        <div className="border-t border-slate-200 p-3">
          <button
            type="button"
            onClick={handleSignOut}
            className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] lg:hidden"
            onClick={() => setMobileOpen(false)}
          >
            <motion.aside
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="flex h-full w-64 flex-col bg-white shadow-xl"
            >
              <div className="flex h-14 items-center justify-between border-b border-slate-200 px-4">
                <span className="text-sm font-bold text-slate-900">{roleLabel} Portal</span>
                <button type="button" onClick={() => setMobileOpen(false)} className="rounded-lg border border-slate-200 p-1.5">
                  <X className="h-4 w-4" />
                </button>
              </div>
              {renderNav(() => setMobileOpen(false))}
              <div className="border-t border-slate-200 p-3">
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sign out
                </button>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs print:hidden sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <nav className="flex min-w-0 items-center gap-1 text-xs text-slate-500">
              <span className="hidden truncate sm:inline">{(user.hasActiveSchoolMembership ? user.schoolName : "") || settings.schoolName || "DriveSaarthi"}</span>
              <ChevronRight className="hidden h-3 w-3 shrink-0 sm:inline" />
              <span className="truncate font-semibold text-slate-900">{activeItem?.label}</span>
            </nav>
          </div>
          <UserProfileMenu
            user={user}
            schoolNameOverride={settings.schoolName || undefined}
            onRequestSignOut={handleSignOut}
          />
        </header>

        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-5 sm:px-6">
          {children}
        </main>
      </div>
    </div>
  );
}

export function RoleShell(props: RoleShellProps) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    let active = true;
    async function verify() {
      const token = getAccessToken();
      let session: AuthUser | null = token ? null : getMockSession();
      if (token) {
        try {
          session = await fetchCurrentUser();
        } catch {
          // Backend unreachable; fall back to cached session only if token exists.
          session = getMockSession();
        }
      }
      if (!active) return;
      if (!session) {
        router.replace('/auth/login');
        return;
      }
      if (session.role !== props.allowedRole) {
        router.replace(getDashboardPathForRole(session.role));
        return;
      }
      setUser(session);
    }
    verify();
    return () => {
      active = false;
    };
  }, [router, props.allowedRole]);

  useEffect(() => {
    const syncAuth = () => {
      const latest = getStoredSession();
      if (!latest) {
        setUser(null);
        router.replace("/auth/login");
        return;
      }
      if (latest.role !== props.allowedRole) {
        router.replace(getDashboardPathForRole(latest.role));
        return;
      }
      setUser(latest);
    };
    window.addEventListener(AUTH_SESSION_UPDATED_EVENT, syncAuth);
    window.addEventListener("storage", syncAuth);
    return () => {
      window.removeEventListener(AUTH_SESSION_UPDATED_EVENT, syncAuth);
      window.removeEventListener("storage", syncAuth);
    };
  }, [router, props.allowedRole]);

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F7F9]">
        <div className="flex flex-col items-center gap-2 rounded-xl border border-slate-200 bg-white px-8 py-6">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
          <p className="text-xs font-medium text-slate-600">Checking access...</p>
        </div>
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <OwnerStoreProvider>
        <RoleShellInner {...props} user={user} />
        <QuickActionModals />
        <ToastStack />
      </OwnerStoreProvider>
    </MotionConfig>
  );
}

