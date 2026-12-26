"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MotionConfig } from "framer-motion";
import { Loader2 } from "lucide-react";
import { OwnerHeader } from "@/components/owner/OwnerHeader";
import { OwnerSidebar } from "@/components/owner/OwnerSidebar";
import { OwnerStoreProvider } from "@/components/owner/OwnerStoreProvider";
import { QuickActionModals } from "@/components/owner/QuickActionModals";
import { ToastStack } from "@/components/owner/ToastStack";
import { getDashboardPathForRole, getMockSession } from "@/services/auth.service";

const SIDEBAR_PREF_KEY = "drivesaarthi_owner_sidebar_collapsed";

export default function OwnerLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const session = getMockSession();
    if (!session) {
      router.replace("/auth/login");
      return;
    }
    if (session.role !== "owner") {
      router.replace(getDashboardPathForRole(session.role));
      return;
    }
    try {
      if (window.localStorage.getItem(SIDEBAR_PREF_KEY) === "1") {
        setSidebarCollapsed(true);
      }
    } catch {
      // Ignore storage read errors
    }
    setAuthChecked(true);
  }, [router]);

  const handleToggleCollapse = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_PREF_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  };

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4">
        <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-200 bg-white px-8 py-6 shadow-xs">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-700" />
          <p className="text-xs font-medium text-slate-600">Checking session...</p>
        </div>
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <OwnerStoreProvider>
        <div className="flex min-h-screen w-full overflow-x-hidden bg-[#F8FAFC] text-[#101D32]">
          <OwnerSidebar
            collapsed={sidebarCollapsed}
            mobileOpen={mobileMenuOpen}
            onToggleCollapse={handleToggleCollapse}
            onCloseMobile={() => setMobileMenuOpen(false)}
          />

          <div className="flex min-w-0 flex-1 flex-col">
            <OwnerHeader onOpenMobileMenu={() => setMobileMenuOpen(true)} />
            <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 print:max-w-none print:p-0 sm:px-6 lg:px-7">
              {children}
            </main>
          </div>
        </div>

        <QuickActionModals />
        <ToastStack />
      </OwnerStoreProvider>
    </MotionConfig>
  );
}

