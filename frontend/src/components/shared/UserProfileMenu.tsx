"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  Building2,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldAlert,
  User,
} from "lucide-react";
import { getRoleDisplayLabel, getUserInitials } from "@/services/auth.service";
import { AuthUser } from "@/types/auth";

interface UserProfileMenuProps {
  user: AuthUser | null;
  onRequestSignOut: () => void;
  /** Optional override for the active school name (e.g. live school settings in Owner portal). */
  schoolNameOverride?: string;
  /** When provided, runs on clicking Sign Out directly (if omitted, parent opens a confirm dialog). */
  onCloseExternal?: () => void;
}

export function UserProfileMenu({
  user,
  onRequestSignOut,
  schoolNameOverride,
  onCloseExternal,
}: UserProfileMenuProps) {
  const [open, setOpen] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setImgFailed(false);
  }, [user?.avatarUrl, user?.id]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  if (!user) {
    return (
      <div className="flex h-9 items-center gap-2 px-1.5" aria-busy="true">
        <span className="h-7 w-7 animate-pulse rounded-lg bg-slate-200" />
        <span className="hidden space-y-1 sm:block">
          <span className="block h-3 w-20 animate-pulse rounded bg-slate-200" />
          <span className="block h-2.5 w-14 animate-pulse rounded bg-slate-100" />
        </span>
      </div>
    );
  }

  const displayName = user.fullName?.trim() || user.email || "User";
  const roleLabel = getRoleDisplayLabel(user);
  const initials = getUserInitials(user.fullName, user.email);
  const hasSchool = Boolean(user.hasActiveSchoolMembership) && Boolean(schoolNameOverride || user.schoolName);
  const activeSchoolName = hasSchool ? (schoolNameOverride || user.schoolName) : "";
  const showAvatarImage = Boolean(user.avatarUrl && !imgFailed);

  const roleBadgeCls =
    user.backendRole === "super_admin" || user.isSuperAdmin
      ? "bg-purple-50 text-purple-700 ring-purple-200"
      : !user.hasActiveSchoolMembership && !user.isSuperAdmin
        ? "bg-amber-50 text-amber-700 ring-amber-200"
        : user.role === "owner"
          ? "bg-indigo-50 text-indigo-700 ring-indigo-200"
          : user.role === "staff"
            ? "bg-sky-50 text-sky-700 ring-sky-200"
            : user.role === "instructor"
              ? "bg-teal-50 text-teal-700 ring-teal-200"
              : "bg-slate-100 text-slate-700 ring-slate-200";

  const avatar = showAvatarImage ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={user.avatarUrl as string}
      alt={displayName}
      onError={() => setImgFailed(true)}
      className="h-7 w-7 shrink-0 rounded-lg border border-slate-200 object-cover"
    />
  ) : (
    <span
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#101D32] text-[11px] font-semibold text-white"
      aria-hidden="true"
    >
      {initials}
    </span>
  );

  const largeAvatar = showAvatarImage ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={user.avatarUrl as string}
      alt={displayName}
      onError={() => setImgFailed(true)}
      className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 object-cover"
    />
  ) : (
    <span
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#101D32] text-xs font-semibold text-white"
      aria-hidden="true"
    >
      {initials}
    </span>
  );

  const portalDashboardHref =
    user.role === "staff"
      ? "/staff/dashboard"
      : user.role === "instructor"
        ? "/instructor/dashboard"
        : user.role === "student"
          ? "/student/dashboard"
          : "/owner/dashboard";

  return (
    <div ref={menuRef} className="relative" data-testid="profile-menu">
      <button
        type="button"
        onClick={() => {
          onCloseExternal?.();
          setOpen((prev) => !prev);
        }}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`Account menu for ${displayName}`}
        className="flex h-9 cursor-pointer items-center gap-2.5 rounded-lg border border-transparent px-1.5 transition-colors hover:border-slate-200 hover:bg-slate-50"
      >
        {avatar}
        <span className="hidden text-left leading-tight sm:block">
          <span className="block max-w-[144px] truncate text-[12px] font-semibold text-[#101D32]">
            {displayName}
          </span>
          <span className="block text-[11px] text-slate-500">{roleLabel}</span>
        </span>
        <ChevronDown
          className={`hidden h-3.5 w-3.5 text-slate-400 transition-transform sm:block ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className="absolute right-0 top-11 z-40 w-68 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
          >
            <div className="border-b border-slate-100 bg-slate-50/80 px-3.5 py-3">
              <div className="flex items-start gap-2.5">
                {largeAvatar}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-[#101D32]">
                    {displayName}
                  </p>
                  <p className="truncate text-[12px] text-slate-500">{user.email}</p>
                  <span
                    className={`mt-1.5 inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${roleBadgeCls}`}
                  >
                    {roleLabel}
                  </span>
                </div>
              </div>
              {activeSchoolName ? (
                <div className="mt-2.5 flex items-center gap-1.5 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 text-[11px] text-slate-600">
                  <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span className="truncate font-medium text-slate-700">
                    {activeSchoolName}
                  </span>
                </div>
              ) : !user.isSuperAdmin ? (
                <div className="mt-2.5 flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span className="truncate font-medium">No active school linked</span>
                </div>
              ) : null}
            </div>

            <div className="p-1.5">
              {user.role === "owner" ? (
                <>
                  <Link
                    href="/owner/settings?tab=account"
                    role="menuitem"
                    onClick={() => setOpen(false)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-[#101D32]"
                  >
                    <User className="h-4 w-4 text-slate-400" />
                    <span>My Profile</span>
                  </Link>
                  <Link
                    href="/owner/settings?tab=school"
                    role="menuitem"
                    onClick={() => setOpen(false)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-[#101D32]"
                  >
                    <Settings className="h-4 w-4 text-slate-400" />
                    <span>Account Settings</span>
                  </Link>
                </>
              ) : user.role === "student" ? (
                <>
                  <Link
                    href="/student/dashboard"
                    role="menuitem"
                    onClick={() => setOpen(false)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-[#101D32]"
                  >
                    <LayoutDashboard className="h-4 w-4 text-slate-400" />
                    <span>Dashboard</span>
                  </Link>
                  <Link
                    href="/student/profile"
                    role="menuitem"
                    onClick={() => setOpen(false)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-[#101D32]"
                  >
                    <User className="h-4 w-4 text-slate-400" />
                    <span>My Profile</span>
                  </Link>
                  <Link
                    href="/student/settings"
                    role="menuitem"
                    onClick={() => setOpen(false)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-[#101D32]"
                  >
                    <Settings className="h-4 w-4 text-slate-400" />
                    <span>Settings</span>
                  </Link>
                </>
              ) : (
                <Link
                  href={portalDashboardHref}
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-[#101D32]"
                >
                  <LayoutDashboard className="h-4 w-4 text-slate-400" />
                  <span>My Dashboard</span>
                </Link>
              )}
            </div>

            <div className="border-t border-slate-100 p-1.5">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onRequestSignOut();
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
  );
}

