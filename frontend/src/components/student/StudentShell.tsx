"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Award,
  Bell,
  BookOpen,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  CreditCard,
  GraduationCap,
  HelpCircle,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  TrendingUp,
  User,
  X,
} from "lucide-react";
import {
  getDashboardPathForRole,
  getUserInitials,
  logoutUser,
} from "@/services/auth.service";
import { BackendStatusPill } from "@/components/shared/BackendStatusPill";
import { UserProfileMenu } from "@/components/shared/UserProfileMenu";
import { ConfirmDialog } from "@/components/owner/ConfirmDialog";
import {
  StudentDataProvider,
  useStudentData,
} from "@/components/student/StudentDataProvider";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  requiresAdmission?: boolean;
  showUnreadBadge?: boolean;
}

const PRIMARY_NAV: NavItem[] = [
  { label: "Dashboard", href: "/student/dashboard", icon: LayoutDashboard },
  { label: "My Courses", href: "/student/course", icon: BookOpen },
  {
    label: "My Enrollments",
    href: "/student/enrollments",
    icon: ClipboardList,
    requiresAdmission: true,
  },
  {
    label: "My Learning",
    href: "/student/progress",
    icon: TrendingUp,
    requiresAdmission: true,
  },
  {
    label: "My Schedule",
    href: "/student/lessons",
    icon: CalendarClock,
    requiresAdmission: true,
  },
  {
    label: "My Instructor",
    href: "/student/instructor",
    icon: GraduationCap,
    requiresAdmission: true,
  },
  {
    label: "Payments & Fees",
    href: "/student/payments",
    icon: CreditCard,
    requiresAdmission: true,
  },
  {
    label: "Certificates",
    href: "/student/certificates",
    icon: Award,
    requiresAdmission: true,
  },
  {
    label: "Notifications",
    href: "/student/notifications",
    icon: Bell,
    showUnreadBadge: true,
  },
  { label: "Support & Help", href: "/student/support", icon: HelpCircle },
  { label: "My Profile", href: "/student/profile", icon: User },
  { label: "Settings", href: "/student/settings", icon: Settings },
];

const PUBLIC_STUDENT_ROUTES = new Set([
  "/student/login",
  "/student/register",
  "/student/forgot-password",
  "/student/reset-password",
  "/student/activate",
]);

function getPageTitle(pathname: string): string {
  if (pathname.startsWith("/student/dashboard")) return "Student Dashboard";
  if (pathname.startsWith("/student/course")) return "My Courses";
  if (pathname.startsWith("/student/enrollments")) return "My Enrollments";
  if (pathname.startsWith("/student/progress")) return "My Learning & Progress";
  if (pathname.startsWith("/student/lessons")) return "My Schedule";
  if (pathname.startsWith("/student/instructor")) return "My Instructor";
  if (pathname.startsWith("/student/payments")) return "Payments & Transactions";
  if (pathname.startsWith("/student/certificates")) return "Certificates";
  if (pathname.startsWith("/student/notifications")) return "Notifications";
  if (pathname.startsWith("/student/support")) return "Support & Help";
  if (pathname.startsWith("/student/profile")) return "My Profile";
  if (pathname.startsWith("/student/settings")) return "Settings";
  if (pathname.startsWith("/student/documents")) return "My Documents";
  if (pathname.startsWith("/student/licence")) return "Licence Tracking";
  if (pathname.startsWith("/student/practice-tests")) return "Practice Tests";
  return "Student Portal";
}

function StudentShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    user,
    authLoading,
    overview,
    admissions,
    unreadCount,
    hasActiveMembership,
    refresh,
    refreshing,
  } = useStudentData();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/student/login");
      return;
    }
    if (user.role !== "student") {
      router.replace(getDashboardPathForRole(user.role));
    }
  }, [authLoading, user, router]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const handleLogout = async () => {
    setConfirmLogout(false);
    await logoutUser();
    router.push("/student/login");
  };

  if (authLoading || !user || user.role !== "student") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F7FB]">
        <div className="flex flex-col items-center gap-3">
          <span className="h-8 w-8 animate-spin rounded-full border-2 border-[#172B4D] border-t-transparent" />
          <p className="text-xs font-medium text-slate-500">Loading your Student Portal…</p>
        </div>
      </div>
    );
  }

  const studentName = overview?.student.full_name || user.fullName || user.email;
  const studentCode =
    overview?.student.admission_number ||
    admissions[0]?.admission_number ||
    (hasActiveMembership ? "Admitted Student" : "Admission Pending");
  const schoolName =
    overview?.school.name || user.schoolName || "DriveSaarthi Academy";
  const initials = getUserInitials(studentName, user.email);

  const renderSidebarContent = (isCollapsed: boolean) => (
    <div className="flex h-full flex-col bg-[#101D32] text-white">
      {/* Brand header */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
        <Link
          href="/student/dashboard"
          className={`flex items-center gap-2.5 overflow-hidden ${
            isCollapsed ? "justify-center" : ""
          }`}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#3978E8] to-[#17AFA0] text-sm font-extrabold text-white shadow-md">
            DS
          </span>
          {!isCollapsed ? (
            <span className="min-w-0 leading-tight">
              <span className="block truncate font-[family-name:var(--font-heading)] text-[15px] font-bold tracking-tight text-white">
                DriveSaarthi
              </span>
              <span className="block truncate text-[10px] font-medium uppercase tracking-[0.12em] text-sky-300/80">
                Student Portal
              </span>
            </span>
          ) : null}
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Student identity card */}
      <div className="border-b border-white/10 px-3 py-3">
        <div
          className={`flex items-center gap-2.5 rounded-xl bg-white/[0.06] p-2 ${
            isCollapsed ? "justify-center" : ""
          }`}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#17AFA0]/20 text-xs font-bold text-[#5EEAD4] ring-1 ring-[#17AFA0]/40">
            {initials}
          </span>
          {!isCollapsed ? (
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-white">
                {studentName}
              </p>
              <p className="truncate text-[11px] font-medium text-slate-300">
                ID: {studentCode}
              </p>
            </div>
          ) : null}
        </div>
      </div>

      {/* 12 primary navigation links */}
      <nav
        className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3"
        aria-label="Student Portal Navigation"
      >
        {PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href ||
            (item.href !== "/student/dashboard" &&
              pathname.startsWith(`${item.href}/`));
          const locked = Boolean(item.requiresAdmission && !hasActiveMembership);

          if (locked) {
            return (
              <div
                key={item.href}
                title={`${item.label} unlocks after admission confirmation`}
                className={`flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium text-slate-400/60 ${
                  isCollapsed ? "justify-center" : ""
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!isCollapsed ? (
                  <>
                    <span className="flex-1 truncate">{item.label}</span>
                    <Lock className="h-3.5 w-3.5 shrink-0 opacity-70" />
                  </>
                ) : null}
              </div>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              title={isCollapsed ? item.label : undefined}
              className={`group relative flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium transition-all ${
                active
                  ? "bg-[#3978E8] text-white shadow-sm"
                  : "text-slate-300 hover:bg-white/[0.07] hover:text-white"
              } ${isCollapsed ? "justify-center" : ""}`}
            >
              {active ? (
                <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-[#17AFA0]" />
              ) : null}
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  active ? "text-white" : "text-slate-400 group-hover:text-white"
                }`}
              />
              {!isCollapsed ? (
                <span className="flex-1 truncate">{item.label}</span>
              ) : null}
              {item.showUnreadBadge && unreadCount > 0 ? (
                <span
                  className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#17AFA0] px-1.5 text-[10px] font-bold text-[#081827] ${
                    isCollapsed ? "absolute right-1.5 top-1" : ""
                  }`}
                >
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      {/* 13th item: Logout + collapse toggle */}
      <div className="shrink-0 space-y-1.5 border-t border-white/10 p-2.5">
        <button
          type="button"
          onClick={() => setConfirmLogout(true)}
          title={isCollapsed ? "Logout" : undefined}
          className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium text-rose-300 transition hover:bg-rose-500/15 hover:text-rose-200 ${
            isCollapsed ? "justify-center" : ""
          }`}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!isCollapsed ? <span>Logout</span> : null}
        </button>

        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="hidden w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/10 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-white/[0.06] hover:text-white lg:flex"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {isCollapsed ? (
            <ChevronRight className="h-4 w-4" />
          ) : (
            <>
              <ChevronLeft className="h-4 w-4" />
              <span>Collapse Sidebar</span>
            </>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F5F7FB] text-[#101D32]">
      {/* Desktop sidebar */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 transition-[width] duration-200 lg:block ${
          collapsed ? "w-[74px]" : "w-[260px]"
        }`}
      >
        {renderSidebarContent(collapsed)}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-[#081827]/60 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-[272px] max-w-[85vw] shadow-2xl">
            {renderSidebarContent(false)}
          </aside>
        </div>
      ) : null}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[#E8EDF4] bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="truncate font-[family-name:var(--font-heading)] text-sm font-bold text-[#101D32] sm:text-base">
                {getPageTitle(pathname)}
              </p>
              <p className="hidden truncate text-[11px] font-medium text-slate-500 sm:block">
                {schoolName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden md:block">
              <BackendStatusPill />
            </div>
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={refreshing}
              title="Sync latest data from server"
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            </button>
            <Link
              href="/student/notifications"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
              aria-label={`Notifications (${unreadCount} unread)`}
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 ? (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#3978E8] px-1 text-[10px] font-bold text-white ring-2 ring-white">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              ) : null}
            </Link>
            <UserProfileMenu
              user={user}
              schoolNameOverride={schoolName}
              onRequestSignOut={() => setConfirmLogout(true)}
            />
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6 lg:p-7">
          {children}
        </main>
      </div>

      <ConfirmDialog
        open={confirmLogout}
        title="Sign out of DriveSaarthi?"
        description="You will be signed out of your Student Portal session on this browser."
        confirmLabel="Sign Out"
        onCancel={() => setConfirmLogout(false)}
        onConfirm={() => void handleLogout()}
      />
    </div>
  );
}

export function StudentShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (PUBLIC_STUDENT_ROUTES.has(pathname)) {
    return <>{children}</>;
  }
  return (
    <StudentDataProvider>
      <StudentShellInner>{children}</StudentShellInner>
    </StudentDataProvider>
  );
}
