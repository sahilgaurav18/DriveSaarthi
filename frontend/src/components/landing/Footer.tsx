"use client";

import React, { useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { DriveSaarthiLogo } from "./Navbar";

type LegalDoc = "privacy" | "terms" | null;

export function Footer() {
  const [activeLegal, setActiveLegal] = useState<LegalDoc>(null);

  return (
    <footer className="border-t border-white/10 bg-[#101D32] text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <DriveSaarthiLogo onDark />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-400">
              Everything Your Driving School Needs, in One Place. Dedicated
              management software for one driving school.
            </p>
          </div>

          <div className="lg:col-span-2">
            <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-white">
              Navigate
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              <li><a href="#home" className="hover:text-[#F2A541]">Home</a></li>
              <li><a href="#features" className="hover:text-[#F2A541]">Features</a></li>
              <li><a href="#how-it-works" className="hover:text-[#F2A541]">How It Works</a></li>
              <li><a href="#about" className="hover:text-[#F2A541]">About</a></li>
              <li><a href="#contact" className="hover:text-[#F2A541]">Contact</a></li>
            </ul>
          </div>

          <div className="lg:col-span-3">
            <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-white">
              Access Portals
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link href="/auth/register" className="hover:text-[#F2A541]">Create School Account</Link></li>
              <li><Link href="/auth/login" className="hover:text-[#F2A541]">Owner Dashboard</Link></li>
              <li><Link href="/auth/login" className="hover:text-[#F2A541]">Staff Desk</Link></li>
              <li><Link href="/auth/login" className="hover:text-[#F2A541]">Instructor Portal</Link></li>
              <li><Link href="/auth/login" className="hover:text-[#F2A541]">Student Portal</Link></li>
            </ul>
          </div>

          <div className="lg:col-span-2">
            <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-white">
              Legal
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => setActiveLegal("privacy")}
                  className="cursor-pointer hover:text-[#F2A541]"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setActiveLegal("terms")}
                  className="cursor-pointer hover:text-[#F2A541]"
                >
                  Terms &amp; Conditions
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-2 border-t border-white/10 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center">
          <p>© 2026 DriveSaarthi. All rights reserved.</p>
          <p>Single Driving School Management System</p>
        </div>
      </div>

      {activeLegal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#101D32]/75 p-4 backdrop-blur-xs"
          onClick={() => setActiveLegal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 text-[#101D32] shadow-xl"
          >
            <div className="flex items-center justify-between gap-4">
              <h4 className="font-heading text-base font-bold">
                {activeLegal === "privacy" ? "Privacy Policy" : "Terms & Conditions"}
              </h4>
              <button
                type="button"
                onClick={() => setActiveLegal(null)}
                aria-label="Close dialog"
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              {activeLegal === "privacy"
                ? "Placeholder privacy notice: Replace with your driving school's official privacy policy before production launch."
                : "Placeholder terms notice: Replace with your driving school's official booking, cancellation, and fee terms before production launch."}
            </p>
          </div>
        </div>
      )}
    </footer>
  );
}
