"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  LogOut,
  Menu,
  Search,
  Settings,
  User,
  X,
} from "lucide-react";
import { clearMockSession, getMockSession } from "@/services/auth.service";
import { ConfirmDialog } from "./ConfirmDialog";
import { getActiveNavFromPath } from "./OwnerSidebar";
import { useOwnerStore } from "./OwnerStoreProvider";

interface OwnerHeaderProps {
  onOpenMobileMenu: () => void;
}

export function OwnerHeader({ onOpenMobileMenu }: OwnerHeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const activeNav = getActiveNavFromPath(pathname);

  const {
    settings,
    globalSearch,
    setGlobalSearch,
    actions,
    resolvedActionIds,
    toggleActionResolved,
    openQuickAction,
    lessons,
    setViewingLesson,
  } = useOwnerStore();

  const [sessionName, setSessionName] = useState("");
  const [sessionEmail, setSessionEmail] = useState("");
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const session = getMockSession();
    if (session) {
      setSessionName(session.fullName);
      setSessionEmail(session.email);
    }
  }, []);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setNotifOpen(false);
        setProfileOpen(false);
        setMobileSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const ownerName = settings.ownerName || sessionName || "Rajesh Deshmukh";
  const ownerEmail = settings.email || sessionEmail || "owner@firstgear.in";
  const openActions = actions.filter((a) => !resolvedActionIds.includes(a.id));
  const initials = ownerName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

  const handleSignOut = () => {
    setSignOutConfirmOpen(false);
    setProfileOpen(false);
    clearMockSession();
    router.replace("/auth/login");
  };

  return (
    <>
      <header className="sticky top-0 z-30 shrink-0 border-b border-slate-200 bg-white/95 backdrop-blur-xs print:hidden">
        <div className="flex h-15 items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label="Open menu"
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 text-slate-700 transition-colors hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px] text-slate-500">
              <Link
                href="/owner/dashboard"
                className="hidden truncate font-medium text-slate-500 transition-colors hover:text-indigo-700 sm:inline"
              >
                {settings.schoolName}
              </Link>
              <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-slate-300 sm:inline" />
              <span className="truncate font-semibold text-[#101D32]">
                {activeNav.label}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Desktop active-module search */}
            <div className="relative hidden md:block">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder={`Search ${activeNav.label.toLowerCase()}...`}
                aria-label="Search across active module"
                className="h-9 w-56 rounded-lg border border-slate-200 bg-slate-50/80 pl-9 pr-3 text-[13px] text-slate-800 placeholder:text-slate-400 outline-none transition-all focus:w-72 focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100"
              />
            </div>

            {/* Mobile search toggle */}
            <button
              type="button"
              onClick={() => setMobileSearchOpen((p) => !p)}
              aria-label={mobileSearchOpen ? "Close search" : "Open search"}
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-[#101D32] md:hidden"
            >
              {mobileSearchOpen ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
            </button>

            {/* Notifications dropdown */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((p) => !p);
                  setProfileOpen(false);
                }}
                aria-label={`Notifications (${openActions.length} open)`}
                className="relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-[#101D32]"
              >
                <Bell className="h-4 w-4" />
                {openActions.length > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-indigo-700 px-1 text-[10px] font-bold text-white ring-2 ring-white tabular-nums">
                    {openActions.length}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                    transition={{ duration: 0.14 }}
                    className="absolute right-0 top-11 z-40 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-3.5 py-2.5">
                      <span className="text-[12px] font-semibold text-[#101D32]">
                        Alerts &amp; Reminders ({openActions.length})
                      </span>
                    </div>
                    {actions.length === 0 ? (
                      <p className="px-3.5 py-6 text-center text-[12px] text-slate-500">
                        No active alerts right now.
                      </p>
                    ) : (
                      <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                        {actions.map((a) => {
                          const done = resolvedActionIds.includes(a.id);
                          return (
                            <li
                              key={a.id}
                              className={`flex items-start justify-between gap-2 px-3.5 py-2.5 text-[12px] ${
                                done ? "opacity-60" : "bg-indigo-50/30"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setNotifOpen(false);
                                  if (a.quickAction) {
                                    openQuickAction(a.quickAction, a.prefillStudentId);
                                  } else if (a.lessonId) {
                                    const target = lessons.find((l) => l.id === a.lessonId);
                                    if (target) setViewingLesson(target);
                                    else router.push("/owner/bookings");
                                  } else if (a.href) {
                                    router.push(a.href);
                                  }
                                }}
                                className="min-w-0 flex-1 cursor-pointer text-left"
                              >
                                <p className="truncate font-semibold text-[#101D32] hover:text-indigo-700">
                                  {a.title}
                                </p>
                                <p className="truncate text-[11px] text-slate-500">{a.meta}</p>
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleActionResolved(a.id)}
                                aria-label={done ? "Mark unread" : "Mark done"}
                                className="mt-0.5 shrink-0 cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-indigo-700"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Vertical divider */}
            <span className="hidden h-6 w-px bg-slate-200 sm:block" aria-hidden="true" />

            {/* Profile dropdown */}
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((p) => !p);
                  setNotifOpen(false);
                }}
                aria-expanded={profileOpen}
                aria-haspopup="menu"
                className="flex h-9 cursor-pointer items-center gap-2.5 rounded-lg border border-transparent px-1.5 transition-colors hover:border-slate-200 hover:bg-slate-50"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#101D32] text-[11px] font-semibold text-white">
                  {initials || "OW"}
                </span>
                <span className="hidden text-left leading-tight sm:block">
                  <span className="block max-w-[132px] truncate text-[12px] font-semibold text-[#101D32]">
                    {ownerName}
                  </span>
                  <span className="block text-[11px] text-slate-500">Owner</span>
                </span>
                <ChevronDown
                  className={`hidden h-3.5 w-3.5 text-slate-400 transition-transform sm:block ${
                    profileOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    role="menu"
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                    transition={{ duration: 0.14 }}
                    className="absolute right-0 top-11 z-40 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
                  >
                    <div className="border-b border-slate-100 bg-slate-50/80 px-3.5 py-3">
                      <p className="truncate text-[13px] font-semibold text-[#101D32]">
                        {ownerName}
                      </p>
                      <p className="truncate text-[12px] text-slate-500">{ownerEmail}</p>
                    </div>
                    <div className="p-1.5">
                      <Link
                        href="/owner/settings?tab=account"
                        role="menuitem"
                        onClick={() => setProfileOpen(false)}
                        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-[#101D32]"
                      >
                        <User className="h-4 w-4 text-slate-400" />
                        <span>My Profile</span>
                      </Link>
                      <Link
                        href="/owner/settings?tab=school"
                        role="menuitem"
                        onClick={() => setProfileOpen(false)}
                        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-[#101D32]"
                      >
                        <Settings className="h-4 w-4 text-slate-400" />
                        <span>Account Settings</span>
                      </Link>
                    </div>
                    <div className="border-t border-slate-100 p-1.5">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileOpen(false);
                          setSignOutConfirmOpen(true);
                        }}
                        className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-rose-600 transition-colors hover:bg-rose-50"
                      >
                        <LogOut className="h-4 w-4" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* Expandable mobile search bar */}
        <AnimatePresence>
          {mobileSearchOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="overflow-hidden border-t border-slate-100 bg-white px-4 py-2.5 md:hidden"
            >
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="search"
                  autoFocus
                  value={globalSearch}
                  onChange={(e) => setGlobalSearch(e.target.value)}
                  placeholder={`Search ${activeNav.label.toLowerCase()}...`}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-[13px] text-slate-800 placeholder:text-slate-400 outline-none focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100"
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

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
