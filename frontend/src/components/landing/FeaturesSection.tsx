import React from "react";
import {
  BookOpen,
  Calendar,
  Car,
  ClipboardCheck,
  CreditCard,
  FileBadge,
  UserCheck,
  Users,
} from "lucide-react";
import { FEATURES } from "./data";

const ICONS = {
  users: Users,
  "user-check": UserCheck,
  car: Car,
  "book-open": BookOpen,
  calendar: Calendar,
  "clipboard-check": ClipboardCheck,
  "credit-card": CreditCard,
  "file-badge": FileBadge,
};

export function FeaturesSection() {
  return (
    <section id="features" className="scroll-mt-20 bg-white py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="font-heading text-xs font-bold uppercase tracking-[0.14em] text-[#176B87]">
            Core Modules
          </p>
          <h2 className="section-display-title mt-3 font-extrabold text-[#101D32]">
            Built for daily driving school{" "}
            <span className="font-serif-accent font-normal italic text-[#176B87]">
              operations
            </span>
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            Eight connected modules that keep admissions, training schedules,
            fleet health, and fees aligned for the entire school.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((feat) => {
            const Icon = ICONS[feat.icon];
            return (
              <article
                key={feat.id}
                className="flex flex-col rounded-xl border border-slate-200 bg-white p-6 transition-colors hover:border-[#176B87]/45 hover:bg-[#F5F7FA]/60"
              >
                <Icon
                  className="h-5 w-5 text-[#176B87]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <h3 className="mt-4 font-heading text-base font-bold text-[#101D32]">
                  {feat.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {feat.description}
                </p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

