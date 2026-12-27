"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  MapPin,
  Star,
  X,
} from "lucide-react";
import { BookingAvailabilitySlotApi, bookingService } from "@/services/booking.service";
import { ConfirmDialog } from "@/components/owner/ConfirmDialog";
import { useStudentData } from "@/components/student/StudentDataProvider";
import {
  BookingStatusBadge,
  EmptyStateCard,
  StudentCard,
  StudentLoadingSkeleton,
  StudentPageHeader,
  formatShortDate,
  formatTimeOnly,
} from "@/components/student/StudentUi";
import { StudentBookingDetailApi } from "@/types/api";

export default function StudentLessonsPage() {
  const { overview, loading, refreshing, refresh } = useStudentData();

  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [pickup, setPickup] = useState("");
  const [selectedEnrollmentId, setSelectedEnrollmentId] = useState<string>("");
  const [slots, setSlots] = useState<BookingAvailabilitySlotApi[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [tab, setTab] = useState<"upcoming" | "history">("upcoming");
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [cancelTarget, setCancelTarget] = useState<StudentBookingDetailApi | null>(null);
  const [feedbackTarget, setFeedbackTarget] = useState<StudentBookingDetailApi | null>(null);
  const [rating, setRating] = useState(5);
  const [feedbackText, setFeedbackText] = useState("");
  const [feedbackBusy, setFeedbackBusy] = useState(false);

  const activeEnrollments = useMemo(
    () => (overview?.enrollments ?? []).filter((e) => e.status === "active"),
    [overview]
  );

  useEffect(() => {
    if (!selectedEnrollmentId && activeEnrollments[0]?.id) {
      setSelectedEnrollmentId(activeEnrollments[0].id);
    }
  }, [activeEnrollments, selectedEnrollmentId]);

  const selectedEnrollment = useMemo(
    () => activeEnrollments.find((e) => e.id === selectedEnrollmentId) ?? activeEnrollments[0] ?? null,
    [activeEnrollments, selectedEnrollmentId]
  );

  const lessonDuration = selectedEnrollment?.course.lesson_duration_minutes ?? 45;

  const loadSlots = useCallback(async () => {
    if (!date) return;
    setSlotsLoading(true);
    try {
      const res = await bookingService.availability({
        date,
        duration_minutes: lessonDuration,
        instructor_id: selectedEnrollment?.assigned_instructor_id || undefined,
      });
      setSlots(res);
    } catch {
      setSlots([]);
    } finally {
      setSlotsLoading(false);
    }
  }, [date, lessonDuration, selectedEnrollment?.assigned_instructor_id]);

  useEffect(() => {
    if (!overview) return;
    void loadSlots();
  }, [overview?.student.id, loadSlots]);

  const bookSlot = async (slot: BookingAvailabilitySlotApi) => {
    if (!overview) return;
    setBookingBusy(true);
    setMessage(null);
    try {
      await bookingService.create({
        student_id: overview.student.id,
        enrollment_id: selectedEnrollment?.id || null,
        instructor_id: slot.instructor_id,
        scheduled_start: slot.scheduled_start,
        scheduled_end: slot.scheduled_end,
        pickup_location: pickup.trim() || undefined,
      });
      setMessage({ type: "success", text: "Lesson booked and synced with your instructor." });
      await Promise.all([refresh(), loadSlots()]);
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Could not book this slot.",
      });
    } finally {
      setBookingBusy(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    const target = cancelTarget;
    setCancelTarget(null);
    setMessage(null);
    try {
      await bookingService.cancel(target.id, "Cancelled by student from portal");
      setMessage({ type: "success", text: "Lesson cancelled successfully." });
      await Promise.all([refresh(), loadSlots()]);
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Could not cancel lesson.",
      });
    }
  };

  const handleSubmitFeedback = async () => {
    if (!feedbackTarget) return;
    setFeedbackBusy(true);
    setMessage(null);
    try {
      await bookingService.submitFeedback(feedbackTarget.id, {
        rating,
        student_feedback: feedbackText.trim() || undefined,
      });
      setFeedbackTarget(null);
      setFeedbackText("");
      setRating(5);
      setMessage({ type: "success", text: "Thank you! Your lesson rating has been saved." });
      await refresh();
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Could not submit feedback.",
      });
    } finally {
      setFeedbackBusy(false);
    }
  };

  if (loading && !overview) return <StudentLoadingSkeleton />;

  const upcomingBookings = overview?.upcoming_bookings ?? [];
  const allBookings = overview?.recent_bookings ?? [];
  const displayedBookings = tab === "upcoming" ? upcomingBookings : allBookings;

  return (
    <div className="space-y-6">
      <StudentPageHeader
        eyebrow="Schedule & Bookings"
        title="My Schedule"
        description="Browse real instructor availability, book practical lessons, manage upcoming sessions, and rate completed classes."
        onRefresh={() => {
          void refresh();
          void loadSlots();
        }}
        refreshing={refreshing || slotsLoading}
      />

      {message ? (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
            message.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {message.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{message.text}</span>
        </div>
      ) : null}

      {/* Book a New Lesson */}
      <StudentCard className="p-6">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-[family-name:var(--font-heading)] text-base font-bold text-[#101D32]">
              Book a Driving Lesson
            </h2>
            <p className="text-xs text-slate-500">
              Slots are verified in real time against school hours, instructor shifts, and conflicts.
            </p>
          </div>
          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
            {lessonDuration} min session
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          {activeEnrollments.length > 0 ? (
            <div>
              <label className="text-xs font-semibold text-slate-600">Course</label>
              <select
                value={selectedEnrollment?.id ?? ""}
                onChange={(e) => setSelectedEnrollmentId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#101D32]"
              >
                {activeEnrollments.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.course.name} ({e.remaining_lessons} left)
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <div>
            <label className="text-xs font-semibold text-slate-600">Preferred Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-[#101D32]"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Pickup Location</label>
            <input
              value={pickup}
              onChange={(e) => setPickup(e.target.value)}
              placeholder="e.g., School gate or home address"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-[#101D32]"
            />
          </div>
        </div>

        <div className="mt-4">
          {slotsLoading ? (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : slots.filter((s) => s.available).length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
              No available slots found on {formatShortDate(date)}. Try another date.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
              {slots
                .filter((s) => s.available)
                .map((s) => (
                  <button
                    key={`${s.instructor_id}-${s.scheduled_start}`}
                    type="button"
                    disabled={bookingBusy}
                    onClick={() => void bookSlot(s)}
                    className="cursor-pointer rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:border-[#3978E8] hover:bg-blue-50/50 disabled:opacity-50"
                  >
                    <p className="text-xs font-bold text-[#101D32]">
                      {formatTimeOnly(s.scheduled_start)} – {formatTimeOnly(s.scheduled_end)}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500">
                      {s.instructor_name}
                    </p>
                  </button>
                ))}
            </div>
          )}
        </div>
      </StudentCard>

      {/* Upcoming / History List */}
      <StudentCard className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab("upcoming")}
              className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                tab === "upcoming"
                  ? "bg-[#101D32] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              Upcoming ({upcomingBookings.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("history")}
              className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                tab === "history"
                  ? "bg-[#101D32] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              All History ({allBookings.length})
            </button>
          </div>
          {overview?.stats.attendance_rate !== null && overview?.stats.attendance_rate !== undefined ? (
            <span className="text-xs font-semibold text-emerald-700">
              Attendance Rate: {overview.stats.attendance_rate}%
            </span>
          ) : null}
        </div>

        <div className="mt-4">
          {displayedBookings.length === 0 ? (
            <EmptyStateCard
              icon={CalendarClock}
              title={tab === "upcoming" ? "No upcoming classes scheduled" : "No lesson history yet"}
              description="Use the availability picker above to book your next practical driving lesson."
            />
          ) : (
            <div className="space-y-3">
              {displayedBookings.map((b) => (
                <div
                  key={b.id}
                  className="flex flex-col gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#101D32]">
                        {formatShortDate(b.scheduled_start)} • {formatTimeOnly(b.scheduled_start)} –{" "}
                        {formatTimeOnly(b.scheduled_end)}
                      </span>
                      <BookingStatusBadge status={b.status} />
                    </div>
                    <p className="text-xs text-slate-600">
                      {b.course_name || "Practical Driving Lesson"}
                      {b.instructor_name ? ` • Instructor: ${b.instructor_name}` : ""}
                      {b.vehicle_label ? ` • ${b.vehicle_label}` : ""}
                    </p>
                    {b.pickup_location ? (
                      <p className="flex items-center gap-1 text-[11px] text-slate-500">
                        <MapPin className="h-3 w-3" />
                        {b.pickup_location}
                      </p>
                    ) : null}
                    {b.rating ? (
                      <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        Rated {b.rating}/5
                      </p>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {["scheduled", "confirmed"].includes(b.status) ? (
                      <button
                        type="button"
                        onClick={() => setCancelTarget(b)}
                        className="cursor-pointer rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        Cancel
                      </button>
                    ) : null}
                    {b.status === "completed" && !b.rating ? (
                      <button
                        type="button"
                        onClick={() => {
                          setFeedbackTarget(b);
                          setRating(5);
                          setFeedbackText("");
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#3978E8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2563EB]"
                      >
                        <Star className="h-3.5 w-3.5" />
                        Rate Lesson
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </StudentCard>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel this driving lesson?"
        description="Late cancellations may count as a used lesson according to your school's cancellation policy."
        confirmLabel="Yes, Cancel Lesson"
        onCancel={() => setCancelTarget(null)}
        onConfirm={() => void handleConfirmCancel()}
      />

      {feedbackTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#081827]/60 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-[#101D32]">Rate Your Lesson</h3>
                <p className="text-xs text-slate-500">
                  {formatShortDate(feedbackTarget.scheduled_start)} •{" "}
                  {feedbackTarget.instructor_name || "Instructor"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFeedbackTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 flex justify-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className="cursor-pointer rounded-lg p-1.5 transition hover:bg-amber-50"
                >
                  <Star
                    className={`h-7 w-7 ${
                      star <= rating
                        ? "fill-amber-400 text-amber-400"
                        : "text-slate-300"
                    }`}
                  />
                </button>
              ))}
            </div>
            <textarea
              value={feedbackText}
              onChange={(e) => setFeedbackText(e.target.value)}
              rows={3}
              placeholder="Share optional feedback about this session…"
              className="mt-4 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#3978E8] focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFeedbackTarget(null)}
                className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Close
              </button>
              <button
                type="button"
                disabled={feedbackBusy}
                onClick={() => void handleSubmitFeedback()}
                className="cursor-pointer rounded-xl bg-[#101D32] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163B5E] disabled:opacity-60"
              >
                {feedbackBusy ? "Saving…" : "Submit Rating"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
