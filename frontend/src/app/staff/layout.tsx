"use client";

import React from "react";
import {
  Calendar,
  ClipboardCheck,
  CreditCard,
  FileBadge,
  LayoutDashboard,
  MessageSquare,
  Users,
} from "lucide-react";
import { RoleNavItem, RoleShell } from "@/components/shared/RoleShell";

const STAFF_NAV: RoleNavItem[] = [
  { label: "Desk Overview", href: "/staff/dashboard", icon: LayoutDashboard },
  { label: "Students", href: "/staff/students", icon: Users },
  { label: "Admissions", href: "/staff/admissions", icon: ClipboardCheck },
  { label: "Enquiries", href: "/staff/enquiries", icon: MessageSquare },
  { label: "Lessons & Schedule", href: "/staff/bookings", icon: Calendar },
  { label: "Attendance", href: "/staff/attendance", icon: ClipboardCheck },
  { label: "Payments & Receipts", href: "/staff/payments", icon: CreditCard },
  { label: "Licences", href: "/staff/licences", icon: FileBadge },
];

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleShell
      allowedRole="staff"
      roleLabel="Staff"
      accentBadgeCls="bg-teal-50 text-teal-700"
      navItems={STAFF_NAV}
    >
      {children}
    </RoleShell>
  );
}

