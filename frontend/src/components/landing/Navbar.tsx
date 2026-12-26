"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";

const NAV_LINKS = [
  { label: "Home", href: "#home" },
  { label: "Features", href: "#features" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "About", href: "#about" },
  { label: "Contact", href: "#contact" },
];

export function DriveSaarthiLogo({ onDark = true }: { onDark?: boolean }) {
  const primary = onDark ? "#FFFFFF" : "#101D32";
  const accent = onDark ? "#F2A541" : "#D98920";
  const cutout = onDark ? "#101D32" : "#FFFFFF";

  return (
    <Link
      href="#home"
      aria-label="DriveSaarthi home"
      className="inline-flex h-8 shrink-0 items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F2A541]"
    >
      <svg
        width="36"
        height="32"
        viewBox="0 0 36 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="h-8 w-auto shrink-0"
      >
        {/* Minimal front car silhouette */}
        <path
          d="M11.6 5.5C12.2 4.3 13.4 3.5 14.8 3.5H21.2C22.6 3.5 23.8 4.3 24.4 5.5L26.2 9.4H27.8C28.8 9.4 29.6 10.2 29.6 11.2V14.7C29.6 15.6 28.9 16.3 28 16.3H8C7.1 16.3 6.4 15.6 6.4 14.7V11.2C6.4 10.2 7.2 9.4 8.2 9.4H9.8L11.6 5.5Z"
          fill={primary}
        />
        {/* Windshield */}
        <path
          d="M13.2 5.9C13.5 5.4 14.1 5.1 14.7 5.1H21.3C21.9 5.1 22.5 5.4 22.8 5.9L24.2 9.1H11.8L13.2 5.9Z"
          fill={cutout}
        />
        {/* Headlights */}
        <rect x="8.6" y="11.4" width="4.2" height="2" rx="1" fill={accent} />
        <rect x="23.2" y="11.4" width="4.2" height="2" rx="1" fill={accent} />
        {/* Clean perspective road */}
        <path
          d="M5.5 29L13 18.8H23L30.5 29H5.5Z"
          fill={primary}
          fillOpacity={onDark ? 0.16 : 0.1}
        />
        <path
          d="M5.5 29L13 18.8"
          stroke={primary}
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <path
          d="M30.5 29L23 18.8"
          stroke={accent}
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M18 19.9V22M18 24.3V28"
          stroke={primary}
          strokeWidth="1.9"
          strokeLinecap="round"
        />
      </svg>

      <span className="font-heading text-[21px] font-extrabold leading-none tracking-[-0.03em]">
        <span style={{ color: primary }}>Drive</span>
        <span style={{ color: accent }}>Saarthi</span>
      </span>
    </Link>
  );
}

export function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-colors duration-200 ${
        scrolled
          ? "border-b border-slate-200 bg-white/95 backdrop-blur-md"
          : "border-b border-white/10 bg-[#101D32]/90 backdrop-blur-sm"
      }`}
    >
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <DriveSaarthiLogo onDark={!scrolled} />

        <nav className="hidden items-center gap-7 lg:flex" aria-label="Primary">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className={`text-sm font-medium transition-colors ${
                scrolled
                  ? "text-slate-700 hover:text-[#176B87]"
                  : "text-slate-200 hover:text-white"
              }`}
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <Link
            href="/auth/login"
            className={`inline-flex h-9 items-center justify-center rounded-lg px-4 text-sm font-semibold transition-colors ${
              scrolled
                ? "text-[#101D32] hover:bg-slate-100"
                : "text-white hover:bg-white/10"
            }`}
          >
            Login
          </Link>
          <Link
            href="/auth/student-signup"
            className="inline-flex h-9 items-center justify-center rounded-lg bg-[#F2A541] px-4 font-heading text-sm font-bold text-[#101D32] transition-colors hover:bg-[#e59530] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F2A541]"
          >
            Student Signup
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen((p) => !p)}
          aria-expanded={menuOpen}
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          className={`inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border lg:hidden ${
            scrolled
              ? "border-slate-200 text-[#101D32]"
              : "border-white/25 text-white"
          }`}
        >
          {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {menuOpen && (
        <div className="border-t border-slate-200 bg-white lg:hidden">
          <nav
            className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-4 sm:px-6"
            aria-label="Mobile"
          >
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-semibold text-[#101D32] hover:bg-[#F5F7FA]"
              >
                {link.label}
              </a>
            ))}
            <div className="mt-3 flex flex-col gap-2 border-t border-slate-100 pt-3">
              <Link
                href="/auth/login"
                onClick={() => setMenuOpen(false)}
                className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-slate-200 text-sm font-semibold text-[#101D32]"
              >
                Login
              </Link>
              <Link
                href="/auth/student-signup"
                onClick={() => setMenuOpen(false)}
                className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#F2A541] font-heading text-sm font-bold text-[#101D32]"
              >
                Student Signup
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
