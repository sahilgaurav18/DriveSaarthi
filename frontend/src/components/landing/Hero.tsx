import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, LogIn } from "lucide-react";

export function Hero() {
  return (
    <section
      id="home"
      className="relative flex min-h-[82vh] items-center overflow-hidden bg-[#101D32] pt-[72px] text-white"
    >
      {/* Optimized full-bleed driving background photo (eager priority LCP) */}
      <Image
        src="/images/hero-driving.jpg"
        alt="Modern compact car driving smoothly along a sunlit tree-lined boulevard"
        fill
        priority
        quality={80}
        sizes="100vw"
        className="object-cover object-center"
      />

      {/* Restrained dark navy overlay for crisp legibility */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-[#101D32]/95 via-[#101D32]/82 to-[#101D32]/40"
      />

      <div className="relative z-10 mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
        <div className="max-w-2xl">
          <p className="font-heading text-xs font-bold uppercase tracking-[0.16em] text-[#F2A541]">
            Single Driving School Management System
          </p>

          <h1 className="hero-display-title mt-5 font-extrabold text-white">
            Everything Your Driving School Needs,{" "}
            <span className="font-serif-accent font-normal italic text-[#F2A541]">
              in One Place.
            </span>
          </h1>

          <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-200 sm:text-lg">
            DriveSaarthi helps one dedicated driving school manage daily
            operations — students, enquiries, instructors, vehicles, lessons,
            attendance, fees, and driving licences — inside a single clear
            workspace.
          </p>

          <div className="mt-9 flex flex-col gap-3.5 sm:flex-row sm:flex-wrap sm:items-center">
            <Link
              href="/auth/register"
              className="group inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-[#F2A541] px-7 font-heading text-sm font-extrabold text-[#101D32] transition-colors hover:bg-[#e59530] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F2A541] focus-visible:ring-offset-2 focus-visible:ring-offset-[#101D32]"
            >
              <span>Get Started</span>
              <ArrowRight
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                strokeWidth={2}
              />
            </Link>
            <Link
              href="/auth/login"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-lg border border-white/30 bg-white/10 px-7 font-heading text-sm font-bold text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            >
              <LogIn className="h-4 w-4" strokeWidth={2} />
              <span>Login to Portal</span>
            </Link>
            <a
              href="#features"
              className="inline-flex h-12 items-center justify-center px-3 font-heading text-sm font-semibold text-slate-200 underline-offset-4 transition-colors hover:text-white hover:underline"
            >
              Explore Features
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
