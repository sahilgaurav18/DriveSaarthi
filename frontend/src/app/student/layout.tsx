"use client";

import React from "react";
import {
  Calendar,
  CreditCard,
  FileBadge,
  GraduationCap,
  LayoutDashboard,
  TrendingUp,
} from "lucide-react";
import { RoleNavItem, RoleShell } from "@/components/shared/RoleShell";

const STUDENT_NAV: RoleNavItem[] = [
  { label: "My Dashboard", href: "/student/dashboard", icon: LayoutDashboard },
  { label: "My Lessons & Book", href: "/student/lessons", icon: Calendar },
  { label: "Driving Progress", href: "/student/progress", icon: TrendingUp },
  { label: "Payments & Receipts", href: "/student/payments", icon: CreditCard },
  { label: "Licence Status", href: "/student/licence", icon: FileBadge },
  { label: "Practice Tests", href: "/student/practice-tests", icon: GraduationCap },
];

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleShell
      allowedRole="student"
      roleLabel="Student"
      accentBadgeCls="bg-emerald-50 text-emerald-700"
      navItems={STUDENT_NAV}
    >
      {children}
    </RoleShell>
  );
}

