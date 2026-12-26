import React from "react";
import Link from "next/link";
import { ArrowRight, Briefcase, Car, GraduationCap, Shield } from "lucide-react";
import { ROLE_OVERVIEW } from "./data";

const ICONS = {
  shield: Shield,
  briefcase: Briefcase,
  steering: Car,
  graduation: GraduationCap,
};

export function RolesSection() {
  return (
    <section className="bg-[#101D32] py-20 text-white sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="font-heading text-xs font-bold uppercase tracking-[0.14em] text-[#F2A541]">
              Role-Based Access
            </p>
            <h2 className="section-display-title mt-3 font-extrabold text-white">
              Four roles, one{" "}
              <span className="font-serif-accent font-normal italic text-[#F2A541]">
                connected
              </span>{" "}
              school platform
            </h2>
          </div>
          <Link
            href="/auth/login"
            className="group inline-flex shrink-0 items-center gap-2 font-heading text-sm font-bold text-[#F2A541] transition-colors hover:text-white"
          >
            <span>Go to Login</span>
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </Link>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {ROLE_OVERVIEW.map((item) => {
            const Icon = ICONS[item.icon];
            return (
              <div
                key={item.role}
                className="flex flex-col rounded-xl border border-white/12 bg-white/[0.04] p-6 transition-colors hover:border-[#F2A541]/40"
              >
                <Icon
                  className="h-5 w-5 text-[#F2A541]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <h3 className="mt-4 font-heading text-lg font-bold text-white">
                  {item.role}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  {item.summary}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

