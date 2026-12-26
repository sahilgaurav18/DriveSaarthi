"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  BookOpen,
  Calendar,
  Car,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  CreditCard,
  FileBadge,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Settings,
  UserCheck,
  UserCog,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  getRoleDisplayLabel,
  getUserInitials,
  logoutUser,
} from "@/services/auth.service";
import { AuthUser } from "@/types/auth";
import { OwnerSectionId } from "@/types/owner";
import { ConfirmDialog } from "./ConfirmDialog";
import { useOwnerStore } from "./OwnerStoreProvider";

export interface OwnerNavItem {
  id: OwnerSectionId;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const OWNER_NAV_GROUPS: Array<{ heading: string; items: OwnerNavItem[] }> = [
  {
    heading: "Core",
    items: [
      { id: "overview", label: "Overview", href: "/owner/dashboard", icon: LayoutDashboard },
      { id: "students", label: "Students", href: "/owner/students", icon: Users },
      { id: "inquiries", label: "Inquiries", href: "/owner/enquiries", icon: MessageSquare },
      { id: "courses", label: "Courses", href: "/owner/courses", icon: BookOpen },
    ],
  },
  {
    heading: "Resources",
    items: [
      { id: "instructors", label: "Instructors", href: "/owner/instructors", icon: UserCheck },
      { id: "staff", label: "Staff", href: "/owner/staff", icon: UserCog },
      { id: "vehicles", label: "Vehicles", href: "/owner/vehicles", icon: Car },
    ],
  },
  {
    heading: "Operations",
    items: [
      { id: "schedule", label: "Lessons & Schedule", href: "/owner/bookings", icon: Calendar },
      { id: "attendance", label: "Attendance & Progress", href: "/owner/attendance", icon: ClipboardCheck },
      { id: "payments", label: "Payments", href: "/owner/payments", icon: CreditCard },
      { id: "expenses", label: "Expenses", href: "/owner/expenses", icon: Wallet },
      { id: "licences", label: "Licence Management", href: "/owner/licences", icon: FileBadge },
    ],
  },
  {
    heading: "Management",
    items: [
      { id: "reports", label: "Reports & Analytics", href: "/owner/reports", icon: BarChart3 },
      { id: "settings", label: "Settings", href: "/owner/settings", icon: Settings },
    ],
  },
];

export const ALL_OWNER_NAV_ITEMS: OwnerNavItem[] = OWNER_NAV_GROUPS.flatMap((g) => g.items);

export function getActiveNavFromPath(pathname: string): OwnerNavItem {
  return (
    ALL_OWNER_NAV_ITEMS.find(
      (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
    ) ?? ALL_OWNER_NAV_ITEMS[0]
  );
}

interface OwnerSidebarProps {
  collapsed: boolean;
  mobileOpen: boolean;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  currentUser?: AuthUser | null;
}

function SidebarBrandMark() {
  return (
    <svg
      width="32"
      height="28"
      viewBox="0 0 36 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="h-7 w-auto shrink-0"
    >
      <path
        d="M11.6 5.5C12.2 4.3 13.4 3.5 14.8 3.5H21.2C22.6 3.5 23.8 4.3 24.4 5.5L26.2 9.4H27.8C28.8 9.4 29.6 10.2 29.6 11.2V14.7C29.6 15.6 28.9 16.3 28 16.3H8C7.1 16.3 6.4 15.6 6.4 14.7V11.2C6.4 10.2 7.2 9.4 8.2 9.4H9.8L11.6 5.5Z"
        fill="#FFFFFF"
      />
      <path
        d="M13.2 5.9C13.5 5.4 14.1 5.1 14.7 5.1H21.3C21.9 5.1 22.5 5.4 22.8 5.9L24.2 9.1H11.8L13.2 5.9Z"
        fill="#172B4D"
      />
      <rect x="8.6" y="11.4" width="4.2" height="2" rx="1" fill="#17AFA0" />
      <rect x="23.2" y="11.4" width="4.2" height="2" rx="1" fill="#17AFA0" />
      <path d="M5.5 29L13 18.8H23L30.5 29H5.5Z" fill="#FFFFFF" fillOpacity={0.14} />
      <path d="M5.5 29L13 18.8" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M30.5 29L23 18.8" stroke="#17AFA0" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
}

export function OwnerSidebar({
  collapsed,
  mobileOpen,
  onToggleCollapse,
  onCloseMobile,
  currentUser,
}: OwnerSidebarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { inquiries, settings } = useOwnerStore();
  const activeItem = getActiveNavFromPath(pathname);

  const [hoveredTip, setHoveredTip] = useState<{ label: string; top: number } | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);

  const openInquiriesCount = inquiries.filter(
    (i) => i.status === "New" || i.status === "Follow-up" || i.status === "Contacted"
  ).length;

  const schoolName =
    settings.schoolName ||
    (currentUser?.hasActiveSchoolMembership ? currentUser.schoolName : "") ||
    "";
  const displayName = currentUser?.fullName?.trim() || currentUser?.email || "";
  const roleLabel = currentUser ? getRoleDisplayLabel(currentUser) : "";
  const initials = currentUser ? getUserInitials(currentUser.fullName, currentUser.email) : "";
  const showAvatar = Boolean(currentUser?.avatarUrl && !avatarFailed);

  const showTip = (e: React.MouseEvent<HTMLElement> | React.FocusEvent<HTMLElement>, label: string) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setHoveredTip({ label, top: rect.top + rect.height / 2 });
  };

  const handleSignOut = async () => {
    setSignOutConfirmOpen(false);
    onCloseMobile();
    await logoutUser();
    router.replace("/auth/login");
  };

  const renderBrand = (isCollapsed: boolean) => (
    <Link
      href="/owner/dashboard"
      onMouseEnter={isCollapsed ? (e) => showTip(e, schoolName || "DriveSaarthi") : undefined}
      onFocus={isCollapsed ? (e) => showTip(e, schoolName || "DriveSaarthi") : undefined}
      onMouseLeave={isCollapsed ? () => setHoveredTip(null) : undefined}
      onBlur={isCollapsed ? () => setHoveredTip(null) : undefined}
      aria-label="DriveSaarthi owner dashboard"
      className={`flex min-w-0 items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17AFA0] ${
        isCollapsed ? "justify-center p-1" : "gap-2.5"
      }`}
    >
      {settings.logoDataUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={settings.logoDataUrl}
          alt={schoolName || "DriveSaarthi"}
          className={`shrink-0 rounded object-contain ${isCollapsed ? "h-8 w-8" : "h-8 w-auto max-w-[140px]"}`}
        />
      ) : (
        <>
          <SidebarBrandMark />
          {!isCollapsed && (
            <span className="font-display truncate text-[17px] font-bold tracking-tight text-[#F8FAFC]">
              Drive<span className="text-[#17AFA0]">Saarthi</span>
            </span>
          )}
        </>
      )}
    </Link>
  );

  const renderNav = (isCollapsed: boolean, afterClick?: () => void) => (
    <nav
      onScroll={isCollapsed ? () => setHoveredTip(null) : undefined}
      className="flex-1 space-y-5 overflow-x-hidden overflow-y-auto px-3 py-4 [scrollbar-color:rgba(255,255,255,0.16)_transparent] [scrollbar-width:thin]"
      aria-label="Owner dashboard navigation"
    >
      {OWNER_NAV_GROUPS.map((group, gIdx) => (
        <div key={group.heading}>
          {!isCollapsed ? (
            <p className="font-heading mb-2 px-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#B8C5D8]/70">
              {group.heading}
            </p>
          ) : (
            gIdx > 0 && <div className="mx-auto mb-3 h-px w-7 bg-white/10" />
          )}
          <div className="space-y-1">
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = activeItem.id === item.id;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-label={isCollapsed ? item.label : undefined}
                  aria-current={isActive ? "page" : undefined}
                  onMouseEnter={isCollapsed ? (e) => showTip(e, item.label) : undefined}
                  onFocus={isCollapsed ? (e) => showTip(e, item.label) : undefined}
                  onMouseLeave={isCollapsed ? () => setHoveredTip(null) : undefined}
                  onBlur={isCollapsed ? () => setHoveredTip(null) : undefined}
                  onClick={() => {
                    setHoveredTip(null);
                    afterClick?.();
                  }}
                  className={`group relative flex h-10 w-full items-center rounded-lg text-[13px] transition-all duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17AFA0] focus-visible:ring-offset-1 focus-visible:ring-offset-[#172B4D] ${
                    isCollapsed ? "justify-center px-0" : "gap-3 px-3"
                  } ${
                    isActive
                      ? "bg-[#3978E8] font-semibold text-white shadow-[0_2px_10px_rgba(57,120,232,0.32)]"
                      : "font-medium text-[#B8C5D8] hover:bg-white/[0.08] hover:text-[#F8FAFC]"
                  }`}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-2 left-0 top-2 w-[3px] rounded-r-full bg-[#17AFA0]"
                    />
                  )}
                  <Icon
                    className={`h-[18px] w-[18px] shrink-0 transition-colors duration-150 ${
                      isActive
                        ? "text-white"
                        : "text-[#B8C5D8] group-hover:text-white"
                    }`}
                  />
                  {!isCollapsed && (
                    <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
                      <span className="truncate font-sans leading-5">{item.label}</span>
                      {item.id === "inquiries" && openInquiriesCount > 0 && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                            isActive
                              ? "bg-white/20 text-white"
                              : "bg-[#17AFA0]/20 text-[#5EEAD4]"
                          }`}
                        >
                          {openInquiriesCount}
                        </span>
                      )}
                    </span>
                  )}
                  {isCollapsed && item.id === "inquiries" && openInquiriesCount > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#17AFA0] ring-2 ring-[#172B4D]"
                    />
                  )}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  const renderFooter = (isCollapsed: boolean) => (
    <div className="shrink-0 border-t border-white/10 p-3">
      {currentUser && (
        <div
          className={`mb-2 flex items-center rounded-lg bg-white/[0.05] ${
            isCollapsed ? "justify-center p-2" : "gap-2.5 px-2.5 py-2"
          }`}
          onMouseEnter={
            isCollapsed
              ? (e) => showTip(e, `${displayName}${schoolName ? ` • ${schoolName}` : ""}`)
              : undefined
          }
          onMouseLeave={isCollapsed ? () => setHoveredTip(null) : undefined}
        >
          {showAvatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={currentUser.avatarUrl as string}
              alt={displayName}
              onError={() => setAvatarFailed(true)}
              className="h-8 w-8 shrink-0 rounded-lg border border-white/15 object-cover"
            />
          ) : (
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#17AFA0]/20 text-[11px] font-bold text-[#5EEAD4]"
              aria-hidden="true"
            >
              {initials}
            </span>
          )}
          {!isCollapsed && (
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-[12px] font-semibold text-[#F8FAFC]">
                {displayName}
              </p>
              <p className="truncate text-[10px] text-[#B8C5D8]">
                {roleLabel}
                {schoolName ? ` • ${schoolName}` : ""}
              </p>
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          setHoveredTip(null);
          setSignOutConfirmOpen(true);
        }}
        onMouseEnter={isCollapsed ? (e) => showTip(e, "Sign Out") : undefined}
        onFocus={isCollapsed ? (e) => showTip(e, "Sign Out") : undefined}
        onMouseLeave={isCollapsed ? () => setHoveredTip(null) : undefined}
        onBlur={isCollapsed ? () => setHoveredTip(null) : undefined}
        aria-label="Sign Out"
        className={`flex h-9 w-full cursor-pointer items-center rounded-lg text-[12px] font-semibold text-[#B8C5D8] transition-all duration-150 hover:bg-rose-500/15 hover:text-rose-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 ${
          isCollapsed ? "justify-center px-0" : "gap-2.5 px-3"
        }`}
      >
        <LogOut className="h-4 w-4 shrink-0" />
        {!isCollapsed && <span>Sign Out</span>}
      </button>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`relative hidden shrink-0 flex-col bg-[#172B4D] text-[#F8FAFC] shadow-[4px_0_24px_-12px_rgba(15,23,42,0.3)] transition-[width] duration-200 ease-out print:hidden lg:flex ${
          collapsed ? "w-[74px]" : "w-[258px]"
        }`}
      >
        {/* Upper Brand Header + Visible Collapse Toggle */}
        <div
          className={`flex h-16 shrink-0 items-center border-b border-white/10 ${
            collapsed ? "flex-col justify-center gap-1 px-2" : "justify-between px-4"
          }`}
        >
          {renderBrand(collapsed)}

          {!collapsed && (
            <button
              type="button"
              onClick={() => {
                setHoveredTip(null);
                onToggleCollapse();
              }}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#B8C5D8] transition-all duration-150 hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17AFA0]"
            >
              <ChevronLeft className="h-4 w-4 transition-transform duration-200" />
            </button>
          )}
        </div>

        {/* Dedicated Expand Button directly below brand mark when collapsed */}
        {collapsed && (
          <div className="flex shrink-0 justify-center border-b border-white/10 py-2">
            <button
              type="button"
              onClick={() => {
                setHoveredTip(null);
                onToggleCollapse();
              }}
              onMouseEnter={(e) => showTip(e, "Expand sidebar")}
              onFocus={(e) => showTip(e, "Expand sidebar")}
              onMouseLeave={() => setHoveredTip(null)}
              onBlur={() => setHoveredTip(null)}
              aria-label="Expand sidebar"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#B8C5D8] transition-all duration-150 hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17AFA0]"
            >
              <ChevronRight className="h-4 w-4 transition-transform duration-200" />
            </button>
          </div>
        )}

        {renderNav(collapsed)}
        {renderFooter(collapsed)}
      </aside>

      {/* Non-clipping fixed tooltip for collapsed desktop sidebar */}
      {collapsed && hoveredTip && (
        <div
          role="tooltip"
          style={{ top: hoveredTip.top }}
          className="pointer-events-none fixed left-[84px] z-50 hidden -translate-y-1/2 whitespace-nowrap rounded-lg border border-white/10 bg-[#0F1F3A] px-2.5 py-1.5 text-[12px] font-medium text-[#F8FAFC] shadow-xl lg:block"
        >
          {hoveredTip.label}
        </div>
      )}

      {/* Mobile Off-Canvas Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] print:hidden lg:hidden"
            onClick={onCloseMobile}
          >
            <motion.aside
              initial={{ x: -288 }}
              animate={{ x: 0 }}
              exit={{ x: -288 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="flex h-full w-72 max-w-[85vw] flex-col bg-[#172B4D] text-[#F8FAFC] shadow-2xl"
              aria-label="Mobile navigation drawer"
            >
              <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
                {renderBrand(false)}
                <button
                  type="button"
                  onClick={onCloseMobile}
                  aria-label="Close sidebar"
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 text-[#B8C5D8] transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17AFA0]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {renderNav(false, onCloseMobile)}
              {renderFooter(false)}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={signOutConfirmOpen}
        title="Sign out of DriveSaarthi?"
        description="You will be returned to the login page and your current browser session will be cleared."
        confirmLabel="Sign Out"
        onCancel={() => setSignOutConfirmOpen(false)}
        onConfirm={handleSignOut}
      />
    </>
  );
}
