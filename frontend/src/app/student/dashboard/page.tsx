"use client";

import React from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  CreditCard,
  GraduationCap,
  HelpCircle,
  Mail,
  MapPin,
  Phone,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useStudentData } from "@/components/student/StudentDataProvider";
import {
  BookingStatusBadge,
  EmptyStateCard,
  EnrollmentStatusBadge,
  PaymentStatusBadge,
  StudentCard,
  StudentLoadingSkeleton,
  formatCategoryLabel,
  formatDateTime,
  formatINR,
  formatRelativeTime,
  formatShortDate,
  formatTimeOnly,
} from "@/components/student/StudentUi";
import { getUserInitials } from "@/services/auth.service";

export default function StudentDashboardPage() {
  const {
    user,
    overview,
    admissions,
    preAdmissionNotifications,
    loading,
    refreshing,
    error,
    hasActiveMembership,
    refresh,
  } = useStudentData();

  if (loading && !overview && admissions.length === 0) {
    return <StudentLoadingSkeleton />;
  }

  // Pre-admission state (no active school membership yet)
  if (!hasActiveMembership || !overview) {
    const todayLabel = new Date().toLocaleDateString("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });

    return (
      <div className="space-y-6">
        <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-[#101D32] via-[#163B5E] to-[#176B87] p-6 text-white shadow-sm sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-sky-200">
            {todayLabel}
          </p>
          <h1 className="mt-2 font-[family-name:var(--font-heading)] text-2xl font-bold sm:text-3xl">
            Welcome, {user?.fullName || "Student"}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-sky-100/90">
            Your student account is verified and active. Once your driving school confirms your
            admission, your courses, class schedule, instructor, payments, and certificates will
            automatically appear here.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/student/course"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#101D32] transition hover:bg-sky-50"
            >
              <BookOpen className="h-4 w-4" />
              Browse School Courses
            </Link>
            <Link
              href="/student/support"
              className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
            >
              <HelpCircle className="h-4 w-4" />
              Contact Support
            </Link>
          </div>
        </div>

        {error ? (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <StudentCard className="p-6 lg:col-span-2">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#101D32]">Admission Status</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Live status synced directly from the school&apos;s admissions desk.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 ring-1 ring-inset ring-amber-200">
                <Clock className="h-3.5 w-3.5" />
                Pending Confirmation
              </span>
            </div>
            <div className="mt-5 space-y-3">
              {admissions.length === 0 ? (
                <EmptyStateCard
                  icon={GraduationCap}
                  title="No admission record linked yet"
                  description="Send an admission enquiry to your preferred driving school through Support & Help so staff can verify and activate your enrollment."
                  actionLabel="Submit Admission Enquiry"
                  actionHref="/student/support"
                />
              ) : (
                admissions.map((adm) => (
                  <div
                    key={adm.id}
                    className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#101D32]">
                        {adm.course_name || "Driving Course Admission"}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Student ID: {adm.admission_number} • Applied {formatShortDate(adm.admission_date)}
                      </p>
                    </div>
                    <PaymentStatusBadge status={adm.admission_status || adm.status} />
                  </div>
                ))
              )}
            </div>
          </StudentCard>

          <StudentCard className="p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#101D32]">Recent Notifications</h2>
              <Link
                href="/student/notifications"
                className="text-xs font-semibold text-[#2563EB] hover:underline"
              >
                View all
              </Link>
            </div>
            <div className="mt-4 space-y-3">
              {preAdmissionNotifications.length === 0 ? (
                <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">
                  No announcements yet. Updates from your school will appear here.
                </p>
              ) : (
                preAdmissionNotifications.slice(0, 4).map((n) => (
                  <div key={n.id} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                    <p className="text-xs font-semibold text-[#101D32]">{n.title}</p>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-600">{n.message}</p>
                    <p className="mt-1.5 text-[11px] text-slate-400">
                      {formatRelativeTime(n.created_at)}
                    </p>
                  </div>
                ))
              )}
            </div>
          </StudentCard>
        </div>
      </div>
    );
  }

  const {
    student,
    school,
    stats,
    enrollments,
    available_courses: availableCourses,
    instructors,
    upcoming_bookings: upcomingBookings,
    payment_summary: paymentSummary,
    payments,
    progress,
    notifications,
    recent_activities: recentActivities,
  } = overview;

  const todayFormatted = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const activeCourses = enrollments.filter((e) => e.display_status !== "cancelled");
  const nextClass = upcomingBookings[0] ?? null;

  const skillChartData = [
    { name: "Mastered", count: progress.mastered_skills, fill: "#0F766E" },
    { name: "Competent", count: progress.competent_skills, fill: "#2563EB" },
    { name: "Practicing", count: progress.practicing_skills, fill: "#F59E0B" },
    { name: "Not Started", count: progress.not_started_skills, fill: "#94A3B8" },
  ];

  const kpis = [
    {
      label: "Total Enrolled Courses",
      value: String(stats.total_enrolled_courses),
      sub: stats.pending_courses > 0 ? `${stats.pending_courses} pending` : "All verified",
      icon: BookOpen,
      tone: "bg-blue-50 text-blue-700",
      href: "/student/enrollments",
    },
    {
      label: "Active Courses",
      value: String(stats.active_courses),
      sub: `${progress.completed_lessons}/${progress.total_enrolled_lessons} lessons done`,
      icon: Sparkles,
      tone: "bg-emerald-50 text-emerald-700",
      href: "/student/course",
    },
    {
      label: "Completed Courses",
      value: String(stats.completed_courses),
      sub: `${stats.certificates_earned} certificate${stats.certificates_earned === 1 ? "" : "s"}`,
      icon: Award,
      tone: "bg-teal-50 text-teal-700",
      href: "/student/certificates",
    },
    {
      label: "Upcoming Classes",
      value: String(stats.upcoming_classes),
      sub: nextClass ? `Next: ${formatShortDate(nextClass.scheduled_start)}` : "None scheduled",
      icon: CalendarClock,
      tone: "bg-sky-50 text-sky-700",
      href: "/student/lessons",
    },
    {
      label: "Pending Payments",
      value: formatINR(stats.pending_payments_amount),
      sub:
        paymentSummary.pending_invoices_count > 0
          ? `${paymentSummary.pending_invoices_count} unpaid invoice${paymentSummary.pending_invoices_count === 1 ? "" : "s"}`
          : "All dues cleared",
      icon: CreditCard,
      tone:
        Number(stats.pending_payments_amount) > 0
          ? "bg-amber-50 text-amber-700"
          : "bg-emerald-50 text-emerald-700",
      href: "/student/payments",
    },
    {
      label: "Overall Progress",
      value: `${stats.overall_learning_progress}%`,
      sub:
        stats.attendance_rate !== null
          ? `${stats.attendance_rate}% attendance`
          : "No attendance yet",
      icon: TrendingUp,
      tone: "bg-indigo-50 text-indigo-700",
      href: "/student/progress",
    },
  ];

  const quickActions = [
    { label: "Browse Courses", href: "/student/course", icon: BookOpen, desc: "Explore & request enrollment" },
    { label: "My Enrollments", href: "/student/enrollments", icon: CheckCircle2, desc: "Track course status" },
    { label: "View Schedule", href: "/student/lessons", icon: CalendarClock, desc: "Book or manage classes" },
    { label: "View Payments", href: "/student/payments", icon: CreditCard, desc: "Invoices & receipts" },
    { label: "My Instructor", href: "/student/instructor", icon: GraduationCap, desc: "Contact assigned trainer" },
    { label: "Raise Support", href: "/student/support", icon: HelpCircle, desc: "Ask fees or schedule help" },
  ];

  return (
    <div className="space-y-6">
      {/* A. Welcome Header */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#101D32] via-[#163B5E] to-[#176B87] p-6 text-white shadow-sm sm:p-7">
        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/15 text-lg font-bold text-white shadow-inner sm:h-16 sm:w-16">
              {getUserInitials(student.full_name, student.email || "")}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#17AFA0]/25 px-2.5 py-0.5 text-[11px] font-semibold text-teal-100 ring-1 ring-teal-300/40">
                  <CheckCircle2 className="h-3 w-3" />
                  {student.admission_status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}
                </span>
                <span className="text-xs font-medium text-sky-200/90">{todayFormatted}</span>
              </div>
              <h1 className="mt-1.5 font-[family-name:var(--font-heading)] text-2xl font-bold tracking-tight sm:text-[28px]">
                Welcome back, {student.full_name}
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-sky-100/90 sm:text-[13px]">
                <span className="font-semibold text-white">ID: {student.admission_number}</span>
                <span>•</span>
                <span>{school.name}</span>
                {school.city ? (
                  <>
                    <span>•</span>
                    <span>{school.city}</span>
                  </>
                ) : null}
                {student.batch_name ? (
                  <>
                    <span>•</span>
                    <span>Batch: {student.batch_name}</span>
                  </>
                ) : null}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/student/lessons"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#101D32] shadow-xs transition hover:bg-sky-50"
            >
              <CalendarClock className="h-4 w-4" />
              Book Lesson
            </Link>
            <Link
              href="/student/course"
              className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
            >
              <BookOpen className="h-4 w-4" />
              Explore Courses
            </Link>
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={refreshing}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-3 py-2.5 text-xs font-semibold text-sky-100 transition hover:bg-white/15 disabled:opacity-60"
            >
              {refreshing ? "Syncing…" : "Sync"}
            </button>
          </div>
        </div>
      </div>

      {error ? (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* B. Statistics Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.label} href={item.href}>
              <StudentCard className="group flex h-full items-start justify-between gap-4 p-5 transition hover:-translate-y-0.5 hover:border-[#CBD5E1] hover:shadow-md">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-500">{item.label}</p>
                  <p className="mt-1.5 font-[family-name:var(--font-heading)] text-2xl font-bold tabular-nums text-[#101D32]">
                    {item.value}
                  </p>
                  <p className="mt-1 truncate text-xs text-slate-500">{item.sub}</p>
                </div>
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition group-hover:scale-105 ${item.tone}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
              </StudentCard>
            </Link>
          );
        })}
      </div>

      {/* C. My Active Courses + D. Upcoming Classes */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-[family-name:var(--font-heading)] text-lg font-bold text-[#101D32]">
                My Active Courses
              </h2>
              <p className="text-xs text-slate-500">
                Real enrollment, fee, instructor, and progress status from your school.
              </p>
            </div>
            <Link
              href="/student/course"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {activeCourses.length === 0 ? (
            <EmptyStateCard
              icon={BookOpen}
              title="No active courses yet"
              description="Browse your school's available driving courses and submit an enrollment request to begin training."
              actionLabel="Browse Courses"
              actionHref="/student/course"
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {activeCourses.slice(0, 4).map((enr) => (
                <StudentCard key={enr.id} className="flex flex-col overflow-hidden">
                  <div className="h-2 w-full bg-gradient-to-r from-[#101D32] via-[#2563EB] to-[#17AFA0]" />
                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                        {formatCategoryLabel(enr.course.vehicle_category)}
                      </span>
                      <EnrollmentStatusBadge status={enr.display_status} />
                    </div>
                    <h3 className="mt-3 text-base font-bold text-[#101D32]">
                      {enr.course.name}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                      {enr.course.description ||
                        `${enr.course.total_lessons} structured practical lessons (${enr.course.lesson_duration_minutes} mins each).`}
                    </p>

                    <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs">
                      <div>
                        <span className="text-slate-400">Duration</span>
                        <p className="font-semibold text-[#101D32]">
                          {enr.course.duration_days} days
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-400">Course Fee</span>
                        <p className="font-semibold tabular-nums text-[#101D32]">
                          {formatINR(enr.invoice_id ? enr.invoice_total : enr.agreed_fee)}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-400">Instructor</span>
                        <p className="truncate font-semibold text-[#101D32]">
                          {enr.instructor?.full_name || "Awaiting assignment"}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-400">Next Class</span>
                        <p className="truncate font-semibold text-[#101D32]">
                          {enr.next_booking
                            ? formatShortDate(enr.next_booking.scheduled_start)
                            : "Not scheduled"}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4">
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-600">
                          {enr.completed_lessons}/{enr.total_lessons} lessons completed
                        </span>
                        <span className="font-bold tabular-nums text-[#101D32]">
                          {enr.progress_percent}%
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#17AFA0] transition-all"
                          style={{ width: `${enr.progress_percent}%` }}
                        />
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                      <PaymentStatusBadge status={enr.payment_status} />
                      <Link
                        href="/student/enrollments"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
                      >
                        View Course <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </StudentCard>
              ))}
            </div>
          )}
        </div>

        {/* D. Upcoming Classes & Schedule */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-[family-name:var(--font-heading)] text-lg font-bold text-[#101D32]">
                Upcoming Classes
              </h2>
              <p className="text-xs text-slate-500">Your next confirmed driving sessions.</p>
            </div>
            <Link
              href="/student/lessons"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
            >
              Schedule <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <StudentCard className="p-4">
            {upcomingBookings.length === 0 ? (
              <div className="py-8 text-center">
                <CalendarClock className="mx-auto h-9 w-9 text-slate-300" />
                <p className="mt-2 text-sm font-semibold text-[#101D32]">No upcoming classes</p>
                <p className="mt-1 text-xs text-slate-500">
                  Book your next slot from available instructor timings.
                </p>
                <Link
                  href="/student/lessons"
                  className="mt-4 inline-flex items-center rounded-xl bg-[#101D32] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#163B5E]"
                >
                  Book a Class
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {upcomingBookings.slice(0, 5).map((b) => (
                  <div
                    key={b.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 transition hover:border-slate-200"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-[#101D32]">
                        {formatShortDate(b.scheduled_start)}
                      </p>
                      <BookingStatusBadge status={b.status} />
                    </div>
                    <p className="mt-1 text-xs font-semibold text-[#2563EB]">
                      {formatTimeOnly(b.scheduled_start)} – {formatTimeOnly(b.scheduled_end)}
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      {b.course_name || "Practical Driving Lesson"}
                      {b.instructor_name ? ` • ${b.instructor_name}` : ""}
                    </p>
                    {b.pickup_location ? (
                      <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                        <MapPin className="h-3 w-3 shrink-0" />
                        <span className="truncate">{b.pickup_location}</span>
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </StudentCard>
        </div>
      </div>

      {/* C2. Available Courses (Strictly separate from My Enrolled Courses) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-[family-name:var(--font-heading)] text-lg font-bold text-[#101D32]">
              Available Courses ({availableCourses.length})
            </h2>
            <p className="text-xs text-slate-500">
              Published courses from {school.name} synced live from the Owner dashboard.
            </p>
          </div>
          <Link
            href="/student/course"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
          >
            Browse catalog <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {availableCourses.length === 0 ? (
          <StudentCard className="p-6 text-center text-xs text-slate-500">
            No additional published courses are currently available for enrollment at {school.name}.
          </StudentCard>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {availableCourses.slice(0, 3).map((course) => (
              <StudentCard key={course.id} className="flex flex-col p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-lg bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                    {formatCategoryLabel(course.vehicle_category)}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-400">{course.code}</span>
                </div>
                <h3 className="mt-3 text-base font-bold text-[#101D32]">{course.name}</h3>
                <p className="mt-1 line-clamp-2 flex-1 text-xs text-slate-500">
                  {course.description ||
                    `${course.total_lessons} structured lessons (${course.lesson_duration_minutes} mins each).`}
                </p>
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <div>
                    <span className="text-[10px] uppercase tracking-wide text-slate-400">
                      {course.duration_days} days • {course.total_lessons} lessons
                    </span>
                    <p className="text-base font-bold tabular-nums text-[#101D32]">
                      {formatINR(course.base_fee)}
                    </p>
                  </div>
                  <Link
                    href="/student/course"
                    className="rounded-xl bg-[#3978E8] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#2563EB]"
                  >
                    Enroll
                  </Link>
                </div>
              </StudentCard>
            ))}
          </div>
        )}
      </section>

      {/* E. Instructor Information + F. Payment Overview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <StudentCard className="p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-[family-name:var(--font-heading)] text-base font-bold text-[#101D32]">
                Assigned Instructors
              </h2>
              <p className="text-xs text-slate-500">
                Trainers assigned exclusively to your enrolled courses.
              </p>
            </div>
            <Link
              href="/student/instructor"
              className="text-xs font-semibold text-[#2563EB] hover:underline"
            >
              View details
            </Link>
          </div>

          <div className="mt-4 space-y-3">
            {instructors.length === 0 ? (
              <p className="rounded-xl bg-slate-50 p-5 text-center text-xs text-slate-500">
                No instructor has been assigned yet. Your school will assign one shortly after enrollment confirmation.
              </p>
            ) : (
              instructors.slice(0, 3).map((inst) => (
                <div
                  key={inst.id}
                  className="flex items-start gap-3.5 rounded-xl border border-slate-100 bg-slate-50/70 p-4"
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#101D32] text-sm font-bold text-white">
                    {getUserInitials(inst.full_name, "")}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-[#101D32]">{inst.full_name}</p>
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                        {inst.is_active ? "Active" : "Inactive"}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {inst.assigned_course_names.join(", ") || "Driving Instructor"}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-600">
                      {inst.phone ? (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3 w-3 text-slate-400" />
                          {inst.phone}
                        </span>
                      ) : null}
                      {inst.email ? (
                        <span className="inline-flex items-center gap-1">
                          <Mail className="h-3 w-3 text-slate-400" />
                          {inst.email}
                        </span>
                      ) : null}
                    </div>
                    {inst.next_class_at ? (
                      <p className="mt-1.5 text-[11px] font-medium text-[#176B87]">
                        Next class: {formatDateTime(inst.next_class_at)}
                      </p>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        </StudentCard>

        <StudentCard className="p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-[family-name:var(--font-heading)] text-base font-bold text-[#101D32]">
                Payment Overview
              </h2>
              <p className="text-xs text-slate-500">
                Authoritative fee balances & verified transaction history.
              </p>
            </div>
            <Link
              href="/student/payments"
              className="text-xs font-semibold text-[#2563EB] hover:underline"
            >
              All transactions
            </Link>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3">
            <div className="rounded-xl bg-slate-50 p-3.5">
              <p className="text-[11px] font-medium text-slate-500">Total Fee</p>
              <p className="mt-1 text-base font-bold tabular-nums text-[#101D32]">
                {formatINR(paymentSummary.total_billed)}
              </p>
            </div>
            <div className="rounded-xl bg-emerald-50/70 p-3.5">
              <p className="text-[11px] font-medium text-emerald-700">Paid</p>
              <p className="mt-1 text-base font-bold tabular-nums text-emerald-800">
                {formatINR(paymentSummary.total_paid)}
              </p>
            </div>
            <div className="rounded-xl bg-amber-50/70 p-3.5">
              <p className="text-[11px] font-medium text-amber-700">Balance</p>
              <p className="mt-1 text-base font-bold tabular-nums text-amber-800">
                {formatINR(paymentSummary.outstanding_balance)}
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            {payments.length === 0 ? (
              <p className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">
                No verified payments recorded yet.
              </p>
            ) : (
              payments.slice(0, 3).map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#101D32]">
                      Receipt {p.receipt_number}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {p.method.toUpperCase()} • {formatShortDate(p.paid_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="text-sm font-bold tabular-nums text-[#101D32]">
                      {formatINR(p.amount)}
                    </span>
                    <PaymentStatusBadge status={p.status} />
                  </div>
                </div>
              ))
            )}
          </div>
        </StudentCard>
      </div>

      {/* G. Learning Progress Chart + H. Recent Activities + I. Notifications */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <StudentCard className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-[family-name:var(--font-heading)] text-base font-bold text-[#101D32]">
                Learning Progress
              </h2>
              <p className="text-xs text-slate-500">
                Skill evaluations & lesson completion
              </p>
            </div>
            <Link
              href="/student/progress"
              className="text-xs font-semibold text-[#2563EB] hover:underline"
            >
              Details
            </Link>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-slate-50 p-3">
              <span className="text-slate-500">Average Score</span>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[#101D32]">
                {progress.total_evaluations > 0 ? `${progress.average_score}/100` : "—"}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <span className="text-slate-500">Attendance Rate</span>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[#101D32]">
                {stats.attendance_rate !== null ? `${stats.attendance_rate}%` : "—"}
              </p>
            </div>
          </div>

          {progress.total_evaluations === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center text-xs text-slate-500">
              No skill evaluations recorded yet. Your instructor will score skills after practical lessons.
            </div>
          ) : (
            <div className="mt-4 h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={skillChartData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {skillChartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </StudentCard>

        <StudentCard className="p-6">
          <h2 className="font-[family-name:var(--font-heading)] text-base font-bold text-[#101D32]">
            Recent Activities
          </h2>
          <p className="text-xs text-slate-500">Live timeline across enrollments, fees & classes.</p>
          <div className="mt-4 space-y-3">
            {recentActivities.length === 0 ? (
              <p className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">
                No activity recorded yet.
              </p>
            ) : (
              recentActivities.slice(0, 6).map((act) => (
                <div key={act.id} className="flex gap-3">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#3978E8]" />
                  <div className="min-w-0 flex-1 border-b border-slate-100 pb-2.5 last:border-0">
                    <p className="truncate text-xs font-semibold text-[#101D32]">{act.title}</p>
                    <p className="truncate text-[11px] text-slate-500">{act.description}</p>
                    <p className="mt-0.5 text-[10px] text-slate-400">
                      {formatRelativeTime(act.timestamp)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </StudentCard>

        <StudentCard className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-[family-name:var(--font-heading)] text-base font-bold text-[#101D32]">
                Notifications
              </h2>
              <p className="text-xs text-slate-500">
                {stats.unread_notifications} unread updates
              </p>
            </div>
            <Link
              href="/student/notifications"
              className="text-xs font-semibold text-[#2563EB] hover:underline"
            >
              View all
            </Link>
          </div>
          <div className="mt-4 space-y-2.5">
            {notifications.length === 0 ? (
              <div className="rounded-xl bg-slate-50 py-8 text-center">
                <Bell className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-2 text-xs text-slate-500">You&apos;re all caught up!</p>
              </div>
            ) : (
              notifications.slice(0, 5).map((n) => (
                <div
                  key={n.id}
                  className={`rounded-xl border p-3 ${
                    n.status !== "read"
                      ? "border-blue-100 bg-blue-50/50"
                      : "border-slate-100 bg-slate-50/50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-[#101D32]">{n.title}</p>
                    {n.status !== "read" ? (
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#3978E8]" />
                    ) : null}
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] text-slate-600">{n.message}</p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    {formatRelativeTime(n.created_at)}
                  </p>
                </div>
              ))
            )}
          </div>
        </StudentCard>
      </div>

      {/* J. Quick Actions */}
      <StudentCard className="p-6">
        <h2 className="font-[family-name:var(--font-heading)] text-base font-bold text-[#101D32]">
          Quick Actions
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {quickActions.map((qa) => {
            const Icon = qa.icon;
            return (
              <Link
                key={qa.label}
                href={qa.href}
                className="group flex flex-col gap-2 rounded-xl border border-[#E8EDF4] bg-slate-50/60 p-4 transition hover:-translate-y-0.5 hover:border-[#3978E8]/40 hover:bg-white hover:shadow-sm"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB] transition group-hover:bg-[#3978E8] group-hover:text-white">
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#101D32]">{qa.label}</p>
                  <p className="text-[11px] text-slate-500">{qa.desc}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </StudentCard>
    </div>
  );
}
