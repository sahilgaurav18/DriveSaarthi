"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  ShieldCheck,
  ShoppingBag,
} from "lucide-react";
import { courseService } from "@/services/course.service";
import { enquiryService } from "@/services/enquiry.service";
import { studentService } from "@/services/student.service";
import { useStudentData } from "@/components/student/StudentDataProvider";
import {
  EmptyStateCard,
  EnrollmentStatusBadge,
  PaymentStatusBadge,
  StudentCard,
  StudentLoadingSkeleton,
  StudentPageHeader,
  formatCategoryLabel,
  formatINR,
  formatShortDate,
} from "@/components/student/StudentUi";
import { CourseReadApi, PublicCourseOptionApi } from "@/types/api";

export default function StudentCoursesPage() {
  const { overview, loading, refreshing, hasActiveMembership, refresh } = useStudentData();

  const [publicCatalog, setPublicCatalog] = useState<PublicCourseOptionApi[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [schools, setSchools] = useState<Array<{ id: string; name: string; city: string | null }>>([]);
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>("");
  const [orderingCourseId, setOrderingCourseId] = useState<string | null>(null);
  const [orderNotes, setOrderNotes] = useState("");
  const [confirmCourse, setConfirmCourse] = useState<CourseReadApi | PublicCourseOptionApi | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (hasActiveMembership && overview) {
      // Admitted students read canonical available_courses directly from overview (zero duplicate GET /courses).
      setCatalogLoading(false);
      return;
    }
    let active = true;
    const loadPublicCatalog = async () => {
      setCatalogLoading(true);
      try {
        const schoolList = await enquiryService.listPublicSchools();
        if (!active) return;
        setSchools(schoolList);
        const targetId = selectedSchoolId || schoolList[0]?.id || "";
        if (targetId && targetId !== selectedSchoolId) {
          setSelectedSchoolId(targetId);
        }
        if (targetId) {
          const courses = await courseService.listPublicBySchool(targetId);
          if (active) setPublicCatalog(courses);
        } else {
          setPublicCatalog([]);
        }
      } catch {
        if (active) setPublicCatalog([]);
      } finally {
        if (active) setCatalogLoading(false);
      }
    };
    void loadPublicCatalog();
    return () => {
      active = false;
    };
  }, [hasActiveMembership, overview?.school.id, selectedSchoolId]);

  const catalog = useMemo<Array<CourseReadApi | PublicCourseOptionApi>>(() => {
    if (hasActiveMembership && overview) {
      return overview.available_courses.map((c) => ({
        ...c,
        school_id: overview.school.id,
      }));
    }
    return publicCatalog;
  }, [hasActiveMembership, overview, publicCatalog]);

  const enrolledCourseIds = useMemo(() => {
    if (!overview) return new Set<string>();
    return new Set(
      overview.enrollments
        .filter((e) => e.status === "active" || e.status === "paused")
        .map((e) => e.course_id)
    );
  }, [overview]);

  const gstRate = Number(overview?.school.default_gst_rate ?? 0);

  const handleOrderCourse = async (course: CourseReadApi | PublicCourseOptionApi) => {
    setOrderingCourseId(course.id);
    setFeedback(null);
    try {
      const res = await studentService.createCourseOrder({
        course_id: course.id,
        notes: orderNotes.trim() || undefined,
      });
      setFeedback({
        type: "success",
        text: res.message,
      });
      setConfirmCourse(null);
      setOrderNotes("");
      await refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Could not submit your course enrollment request.",
      });
    } finally {
      setOrderingCourseId(null);
    }
  };

  if (loading && !overview && catalogLoading) {
    return <StudentLoadingSkeleton />;
  }

  return (
    <div className="space-y-6">
      <StudentPageHeader
        eyebrow="Courses & Catalog"
        title="My Courses"
        description={
          hasActiveMembership
            ? "Track your enrolled programs or request enrollment in additional courses offered by your school."
            : "Explore verified driving courses offered by DriveSaarthi partner schools."
        }
        onRefresh={() => void refresh()}
        refreshing={refreshing}
        actions={
          hasActiveMembership ? (
            <Link
              href="/student/enrollments"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#101D32] hover:bg-slate-50"
            >
              My Enrollments <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : null
        }
      />

      {feedback ? (
        <div
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <div className="flex-1">
            <p>{feedback.text}</p>
            {feedback.type === "success" ? (
              <Link
                href="/student/payments"
                className="mt-1 inline-flex items-center gap-1 text-xs font-semibold underline"
              >
                View Invoice & Payment Status <ArrowRight className="h-3 w-3" />
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Enrolled Courses */}
      {hasActiveMembership && overview ? (
        <section className="space-y-4">
          <h2 className="font-[family-name:var(--font-heading)] text-lg font-bold text-[#101D32]">
            My Enrolled Courses ({overview.enrollments.length})
          </h2>
          {overview.enrollments.length === 0 ? (
            <EmptyStateCard
              icon={BookOpen}
              title="No enrolled courses yet"
              description="Select a course from your school's catalog below to create an enrollment order."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {overview.enrollments.map((enr) => (
                <StudentCard key={enr.id} className="overflow-hidden">
                  <div className="h-1.5 bg-gradient-to-r from-[#101D32] via-[#3978E8] to-[#17AFA0]" />
                  <div className="p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                        {enr.course.code} • {formatCategoryLabel(enr.course.vehicle_category)}
                      </span>
                      <EnrollmentStatusBadge status={enr.display_status} />
                    </div>
                    <h3 className="mt-2.5 text-lg font-bold text-[#101D32]">{enr.course.name}</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      {enr.course.description || "Structured practical and theory driving program."}
                    </p>

                    <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5 text-xs sm:grid-cols-4">
                      <div>
                        <span className="text-slate-400">Duration</span>
                        <p className="font-semibold text-[#101D32]">{enr.course.duration_days} days</p>
                      </div>
                      <div>
                        <span className="text-slate-400">Lessons</span>
                        <p className="font-semibold text-[#101D32]">
                          {enr.completed_lessons}/{enr.total_lessons}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-400">Fee</span>
                        <p className="font-semibold tabular-nums text-[#101D32]">
                          {formatINR(enr.invoice_id ? enr.invoice_total : enr.agreed_fee)}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-400">Payment</span>
                        <div className="mt-0.5">
                          <PaymentStatusBadge status={enr.payment_status} />
                        </div>
                      </div>
                    </div>

                    <div className="mt-4">
                      <div className="mb-1 flex justify-between text-xs">
                        <span className="text-slate-500">
                          Instructor: <strong className="text-[#101D32]">{enr.instructor?.full_name || "Awaiting assignment"}</strong>
                        </span>
                        <span className="font-bold tabular-nums text-[#101D32]">{enr.progress_percent}%</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#17AFA0]"
                          style={{ width: `${enr.progress_percent}%` }}
                        />
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                      <span>Started: {formatShortDate(enr.start_date || enr.enrolled_at)}</span>
                      <div className="flex items-center gap-3">
                        <Link href="/student/lessons" className="font-semibold text-[#2563EB] hover:underline">
                          Schedule
                        </Link>
                        <Link href="/student/payments" className="font-semibold text-[#101D32] hover:underline">
                          Payments
                        </Link>
                      </div>
                    </div>
                  </div>
                </StudentCard>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {/* Available Course Catalog */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-[family-name:var(--font-heading)] text-lg font-bold text-[#101D32]">
              Available Courses ({catalog.length})
            </h2>
            <p className="text-xs text-slate-500">
              Published courses managed by your driving school owner — strictly separate from your active enrollments.
            </p>
          </div>
          {!hasActiveMembership && schools.length > 0 ? (
            <select
              value={selectedSchoolId}
              onChange={(e) => setSelectedSchoolId(e.target.value)}
              className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#101D32]"
            >
              {schools.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {s.city ? ` — ${s.city}` : ""}
                </option>
              ))}
            </select>
          ) : null}
        </div>

        {catalogLoading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-56 animate-pulse rounded-2xl bg-slate-200/70" />
            ))}
          </div>
        ) : catalog.length === 0 ? (
          <EmptyStateCard
            icon={ShoppingBag}
            title="No courses published yet"
            description="Your driving school has not published active courses at the moment. Contact support for upcoming batches."
            actionLabel="Contact Support"
            actionHref="/student/support"
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {catalog.map((course) => {
              const alreadyEnrolled = enrolledCourseIds.has(course.id);
              const baseFee = Number(course.base_fee);
              const estimatedTotal = hasActiveMembership
                ? baseFee + (baseFee * gstRate) / 100
                : baseFee;

              return (
                <StudentCard key={course.id} className="flex flex-col p-5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded-lg bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                      {formatCategoryLabel(course.vehicle_category)}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-400">{course.code}</span>
                  </div>
                  <h3 className="mt-3 text-base font-bold text-[#101D32]">{course.name}</h3>
                  <p className="mt-1.5 line-clamp-3 flex-1 text-xs text-slate-500">
                    {course.description ||
                      `Comprehensive ${course.total_lessons}-lesson driving training package.`}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-3 text-[11px] text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      {course.duration_days} days
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      {course.total_lessons} × {course.lesson_duration_minutes} mins
                    </span>
                    {course.includes_licence_assistance ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Licence help
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-4 flex items-end justify-between border-t border-slate-100 pt-4">
                    <div>
                      <p className="text-[11px] text-slate-400">
                        {hasActiveMembership && gstRate > 0 ? `Base + ${gstRate}% GST` : "Course Fee"}
                      </p>
                      <p className="text-lg font-bold tabular-nums text-[#101D32]">
                        {formatINR(estimatedTotal)}
                      </p>
                    </div>

                    {!hasActiveMembership ? (
                      <Link
                        href="/student/support"
                        className="rounded-xl bg-[#101D32] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#163B5E]"
                      >
                        Enquire
                      </Link>
                    ) : alreadyEnrolled ? (
                      <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Enrolled
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmCourse(course)}
                        className="cursor-pointer rounded-xl bg-[#3978E8] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#2563EB]"
                      >
                        Request Enrollment
                      </button>
                    )}
                  </div>
                </StudentCard>
              );
            })}
          </div>
        )}
      </section>

      {/* Confirmation Modal */}
      {confirmCourse ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#081827]/60 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-[#101D32]">Confirm Course Order</h3>
            <p className="mt-1 text-xs text-slate-500">
              This creates an official pending-payment enrollment & GST invoice linked to your
              student record. Your enrollment activates automatically once your school verifies
              payment.
            </p>
            <div className="mt-4 rounded-xl bg-slate-50 p-4 text-xs">
              <p className="font-bold text-[#101D32]">{confirmCourse.name}</p>
              <p className="mt-1 text-slate-600">
                {confirmCourse.total_lessons} lessons • {confirmCourse.duration_days} days
              </p>
              <div className="mt-3 space-y-1 border-t border-slate-200 pt-2.5 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-500">Base fee</span>
                  <span className="font-semibold">{formatINR(confirmCourse.base_fee)}</span>
                </div>
                {gstRate > 0 ? (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Estimated GST ({gstRate}%)</span>
                    <span className="font-semibold">
                      {formatINR((Number(confirmCourse.base_fee) * gstRate) / 100)}
                    </span>
                  </div>
                ) : null}
                <div className="flex justify-between text-sm font-bold text-[#101D32]">
                  <span>Total Payable</span>
                  <span>
                    {formatINR(
                      Number(confirmCourse.base_fee) +
                        (Number(confirmCourse.base_fee) * gstRate) / 100
                    )}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-4">
              <label className="text-xs font-semibold text-slate-700">
                Batch preference or note (optional)
              </label>
              <textarea
                value={orderNotes}
                onChange={(e) => setOrderNotes(e.target.value)}
                rows={2}
                placeholder="e.g., Morning weekday slots preferred"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#3978E8] focus:outline-none"
              />
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmCourse(null);
                  setOrderNotes("");
                }}
                className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={orderingCourseId === confirmCourse.id}
                onClick={() => void handleOrderCourse(confirmCourse)}
                className="cursor-pointer rounded-xl bg-[#101D32] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163B5E] disabled:opacity-60"
              >
                {orderingCourseId === confirmCourse.id ? "Creating order…" : "Create Order & Invoice"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
