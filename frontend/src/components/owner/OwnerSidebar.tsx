"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  BookOpen,
  Calendar,
  Car,
  ClipboardCheck,
  CreditCard,
  FileBadge,
  LayoutDashboard,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  UserCheck,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { OwnerSectionId } from "@/types/owner";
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
}

export function OwnerSidebar({
  collapsed,
  mobileOpen,
  onToggleCollapse,
  onCloseMobile,
}: OwnerSidebarProps) {
  const pathname = usePathname();
  const { inquiries, settings } = useOwnerStore();
  const activeItem = getActiveNavFromPath(pathname);
  const [hoveredTip, setHoveredTip] = useState<{ label: string; top: number } | null>(null);
  const openInquiriesCount = inquiries.filter(
    (i) => i.status === "New" || i.status === "Follow-up" || i.status === "Contacted"
  ).length;

  const showTip = (e: React.MouseEvent<HTMLElement>, label: string) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setHoveredTip({ label, top: rect.top + rect.height / 2 });
  };

  const renderBrand = (isCollapsed: boolean) => (
    <Link
      href="/owner/dashboard"
      onMouseEnter={isCollapsed ? (e) => showTip(e, settings.schoolName || "DriveSaarthi") : undefined}
      onMouseLeave={isCollapsed ? () => setHoveredTip(null) : undefined}
      className={`flex items-center overflow-hidden ${isCollapsed ? "justify-center" : "gap-2"}`}
    >
      {settings.logoDataUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={settings.logoDataUrl}
          alt={settings.schoolName}
          className={`object-contain ${isCollapsed ? "h-8 w-8 rounded" : "h-8 w-auto max-w-[164px]"}`}
        />
      ) : isCollapsed ? (
        <Image
          src="/logos/drivesaarthi-icon.png"
          alt="DriveSaarthi"
          width={36}
          height={32}
          priority
          className="h-7 w-auto object-contain"
        />
      ) : (
        <Image
          src="/logos/drivesaarthi-logo.png"
          alt="DriveSaarthi"
          width={162}
          height={40}
          priority
          className="h-8 w-auto object-contain"
        />
      )}
    </Link>
  );

  const renderNav = (isCollapsed: boolean, afterClick?: () => void) => (
    <nav
      onScroll={isCollapsed ? () => setHoveredTip(null) : undefined}
      className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
      aria-label="Owner dashboard navigation"
    >
      {OWNER_NAV_GROUPS.map((group, gIdx) => (
        <div key={group.heading}>
          {!isCollapsed ? (
            <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
              {group.heading}
            </p>
          ) : (
            gIdx > 0 && <div className="mx-auto mb-3 h-px w-7 bg-slate-200" />
          )}
          <div className="space-y-0.5">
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
                  onMouseLeave={isCollapsed ? () => setHoveredTip(null) : undefined}
                  onClick={() => {
                    setHoveredTip(null);
                    afterClick?.();
                  }}
                  className={`group relative flex w-full items-center gap-2.5 rounded-lg py-2 text-[13px] transition-colors ${
                    isActive
                      ? "bg-indigo-50 font-semibold text-[#101D32]"
                      : "font-medium text-slate-600 hover:bg-slate-100/80 hover:text-[#101D32]"
                  } ${isCollapsed ? "justify-center px-2" : "px-2.5"}`}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-1.5 left-0 top-1.5 w-[3px] rounded-r-full bg-indigo-700"
                    />
                  )}
                  <Icon
                    className={`h-[17px] w-[17px] shrink-0 transition-colors ${
                      isActive
                        ? "text-indigo-700"
                        : "text-slate-400 group-hover:text-slate-700"
                    }`}
                  />
                  {!isCollapsed && (
                    <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
                      <span className="truncate">{item.label}</span>
                      {item.id === "inquiries" && openInquiriesCount > 0 && (
                        <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 tabular-nums">
                          {openInquiriesCount}
                        </span>
                      )}
                    </span>
                  )}
                  {isCollapsed && item.id === "inquiries" && openInquiriesCount > 0 && (
                    <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white" />
                  )}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <>
      <aside
        className={`relative hidden shrink-0 flex-col border-r border-slate-200 bg-white transition-[width] duration-200 ease-out print:hidden lg:flex ${
          collapsed ? "w-[72px]" : "w-[252px]"
        }`}
      >
        <div
          className={`flex h-15 shrink-0 items-center border-b border-slate-200 ${
            collapsed ? "justify-center px-2" : "px-4"
          }`}
        >
          {renderBrand(collapsed)}
        </div>

        {renderNav(collapsed)}

        <div className="shrink-0 border-t border-slate-200 p-2.5">
          <button
            type="button"
            onClick={() => {
              setHoveredTip(null);
              onToggleCollapse();
            }}
            onMouseEnter={collapsed ? (e) => showTip(e, "Expand sidebar") : undefined}
            onMouseLeave={collapsed ? () => setHoveredTip(null) : undefined}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={`flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-[12px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#101D32] ${
              collapsed ? "justify-center px-0" : ""
            }`}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <>
                <PanelLeftClose className="h-4 w-4" />
                <span>Collapse sidebar</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Non-clipping fixed tooltip for collapsed desktop sidebar */}
      {collapsed && hoveredTip && (
        <div
          role="tooltip"
          style={{ top: hoveredTip.top }}
          className="pointer-events-none fixed left-[82px] z-50 hidden -translate-y-1/2 whitespace-nowrap rounded-md bg-[#101D32] px-2.5 py-1.5 text-[12px] font-medium text-white shadow-lg lg:block"
        >
          {hoveredTip.label}
        </div>
      )}

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] print:hidden lg:hidden"
            onClick={onCloseMobile}
          >
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="flex h-full w-72 max-w-[85vw] flex-col border-r border-slate-200 bg-white shadow-xl"
            >
              <div className="flex h-15 items-center justify-between border-b border-slate-200 px-4">
                {renderBrand(false)}
                <button
                  type="button"
                  onClick={onCloseMobile}
                  aria-label="Close sidebar"
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {renderNav(false, onCloseMobile)}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
