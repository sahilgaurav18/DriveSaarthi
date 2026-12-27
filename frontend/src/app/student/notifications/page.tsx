"use client";

import React, { useMemo, useState } from "react";
import { Bell, Check, CheckCheck } from "lucide-react";
import { notificationService } from "@/services/notification.service";
import { useStudentData } from "@/components/student/StudentDataProvider";
import {
  EmptyStateCard,
  StudentCard,
  StudentLoadingSkeleton,
  StudentPageHeader,
  formatDateTime,
  formatRelativeTime,
} from "@/components/student/StudentUi";

export default function StudentNotificationsPage() {
  const {
    overview,
    preAdmissionNotifications,
    hasActiveMembership,
    loading,
    refreshing,
    refresh,
  } = useStudentData();

  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const items = hasActiveMembership
    ? (overview?.notifications ?? [])
    : preAdmissionNotifications;

  const filtered = useMemo(() => {
    if (filter === "unread") return items.filter((n) => n.status !== "read");
    return items;
  }, [items, filter]);

  const unreadCount = items.filter((n) => n.status !== "read").length;

  const markOneRead = async (id: string) => {
    setBusyId(id);
    try {
      await notificationService.markReadMine(id);
      await refresh();
    } finally {
      setBusyId(null);
    }
  };

  const markAllRead = async () => {
    setMarkingAll(true);
    try {
      await notificationService.markAllReadMine();
      await refresh();
    } finally {
      setMarkingAll(false);
    }
  };

  if (loading && items.length === 0) return <StudentLoadingSkeleton />;

  return (
    <div className="space-y-6">
      <StudentPageHeader
        eyebrow="Updates & Announcements"
        title="Notifications"
        description="Enrollment confirmations, payment receipts, instructor assignments, class reminders, and announcements from your school."
        onRefresh={() => void refresh()}
        refreshing={refreshing}
        actions={
          unreadCount > 0 ? (
            <button
              type="button"
              disabled={markingAll}
              onClick={() => void markAllRead()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#101D32] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#163B5E] disabled:opacity-60"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              {markingAll ? "Marking…" : "Mark all read"}
            </button>
          ) : null
        }
      />

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setFilter("all")}
          className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold ${
            filter === "all"
              ? "bg-[#101D32] text-white"
              : "border border-[#E2E8F0] bg-white text-slate-600"
          }`}
        >
          All ({items.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter("unread")}
          className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold ${
            filter === "unread"
              ? "bg-[#101D32] text-white"
              : "border border-[#E2E8F0] bg-white text-slate-600"
          }`}
        >
          Unread ({unreadCount})
        </button>
      </div>

      {filtered.length === 0 ? (
        <EmptyStateCard
          icon={Bell}
          title={filter === "unread" ? "No unread notifications" : "No notifications yet"}
          description="You will be notified here whenever your school confirms an enrollment, verifies a payment, assigns an instructor, or updates your schedule."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((n) => {
            const isUnread = n.status !== "read";
            return (
              <StudentCard
                key={n.id}
                className={`flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between ${
                  isUnread ? "border-l-4 border-l-[#3978E8] bg-blue-50/30" : ""
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {isUnread ? (
                      <span className="h-2 w-2 rounded-full bg-[#3978E8]" />
                    ) : null}
                    <h3 className="text-sm font-bold text-[#101D32]">{n.title}</h3>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      {n.category.replace(/_/g, " ")}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600">{n.message}</p>
                  <p className="text-[11px] text-slate-400">
                    {formatRelativeTime(n.created_at)} • {formatDateTime(n.created_at)}
                  </p>
                </div>

                {isUnread ? (
                  <button
                    type="button"
                    disabled={busyId === n.id}
                    onClick={() => void markOneRead(n.id)}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#101D32] hover:bg-slate-50 disabled:opacity-60"
                  >
                    <Check className="h-3.5 w-3.5 text-[#3978E8]" />
                    Mark read
                  </button>
                ) : (
                  <span className="shrink-0 text-[11px] font-medium text-slate-400">Read</span>
                )}
              </StudentCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
