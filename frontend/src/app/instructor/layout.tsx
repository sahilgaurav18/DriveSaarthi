"use client";

import React from "react";
import { Calendar, Car, LayoutDashboard, Users } from "lucide-react";
import { RoleNavItem, RoleShell } from "@/components/shared/RoleShell";

const INSTRUCTOR_NAV: RoleNavItem[] = [
  { label: "My Dashboard", href: "/instructor/dashboard", icon: LayoutDashboard },
  { label: "My Schedule", href: "/instructor/schedule", icon: Calendar },
  { label: "My Students & Skills", href: "/instructor/students", icon: Users },
  { label: "Assigned Vehicle", href: "/instructor/vehicle", icon: Car },
];

export default function InstructorLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleShell
      allowedRole="instructor"
      roleLabel="Instructor"
      accentBadgeCls="bg-blue-50 text-blue-700"
      navItems={INSTRUCTOR_NAV}
    >
      {children}
    </RoleShell>
  );
}

