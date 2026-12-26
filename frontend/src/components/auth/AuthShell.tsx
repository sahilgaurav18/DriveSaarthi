import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, CalendarCheck, ShieldCheck, Users } from "lucide-react";

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  image?: string;
}

const HIGHLIGHTS = [
  {
    icon: CalendarCheck,
    title: "Conflict-free scheduling",
    desc: "Book instructor shifts and vehicles cleanly without double bookings.",
  },
  {
    icon: Users,
    title: "Four role workspaces",
    desc: "Dedicated views for Owner, Staff, Instructor, and Student accounts.",
  },
  {
    icon: ShieldCheck,
    title: "Clear fees & licence tracking",
    desc: "Track tuition, GST, RTO fees, and 30-day driving test eligibility.",
  },
];

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
  image = "/images/about-lesson.jpg",
}: AuthShellProps) {
  return (
    <div className="grid min-h-screen grid-cols-1 bg-white lg:grid-cols-12">
      {/* Left: clean form column */}
      <div className="flex flex-col px-5 py-6 sm:px-8 lg:col-span-6 lg:px-12 xl:px-16">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#176B87]"
          >
            <Image
              src="/logos/drivesaarthi-logo.png"
              alt="DriveSaarthi"
              width={176}
              height={44}
              priority
              className="h-9 w-auto object-contain"
            />
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-[#F5F7FA] hover:text-[#101D32] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#176B87]"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
            <span>Back to Home</span>
          </Link>
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          <div className="mb-7">
            <h1 className="font-heading text-2xl font-extrabold tracking-tight text-[#101D32] sm:text-3xl">
              {title}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {subtitle}
            </p>
          </div>

          {children}

          {footer && <div className="mt-6 border-t border-slate-100 pt-5">{footer}</div>}
        </div>

        <p className="text-center text-xs text-slate-400">
          © 2026 DriveSaarthi • Frontend demo authentication preview
        </p>
      </div>

      {/* Right: editorial photographic brand panel (desktop) */}
      <aside className="relative hidden overflow-hidden bg-[#101D32] text-white lg:col-span-6 lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        <Image
          src={image}
          alt="Driving school instructor guiding a learner beside a training car"
          fill
          sizes="50vw"
          quality={78}
          className="object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#101D32] via-[#101D32]/82 to-[#101D32]/70"
        />

        <div className="relative z-10">
          <p className="font-heading text-xs font-bold uppercase tracking-[0.16em] text-[#F2A541]">
            Single Driving School System
          </p>
          <h2 className="mt-5 max-w-lg font-heading text-3xl font-extrabold leading-tight tracking-tight text-white xl:text-4xl">
            Everything your driving school needs,{" "}
            <span className="font-serif-accent font-normal italic text-[#F2A541]">
              in one place.
            </span>
          </h2>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-200">
            One calm workspace connecting your desk staff, instructors,
            training fleet, and learners every day.
          </p>
        </div>

        <div className="relative z-10 space-y-3">
          {HIGHLIGHTS.map(({ icon: Icon, title: hTitle, desc }) => (
            <div
              key={hTitle}
              className="flex items-start gap-3.5 rounded-xl border border-white/12 bg-[#101D32]/65 p-4 backdrop-blur-xs"
            >
              <Icon
                className="mt-0.5 h-5 w-5 shrink-0 text-[#F2A541]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <div>
                <p className="font-heading text-sm font-bold text-white">{hTitle}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-300">{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
