import React from "react";
import Image from "next/image";
import { COURSE_SUMMARY } from "./data";

export function AboutSection() {
  return (
    <section id="about" className="scroll-mt-20 bg-white py-20 sm:py-24">
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:gap-16 lg:px-8">
        <div className="lg:col-span-6">
          <div className="relative aspect-[16/10] overflow-hidden rounded-xl border border-slate-200 bg-[#F5F7FA]">
            <Image
              src="/images/training-ground.jpg"
              alt="Driving school practice ground marked with orange cones for turning and parking drills"
              fill
              quality={78}
              sizes="(min-width: 1024px) 50vw, 100vw"
              className="object-cover"
            />
          </div>
        </div>

        <div className="lg:col-span-6">
          <p className="font-heading text-xs font-bold uppercase tracking-[0.14em] text-[#176B87]">
            About DriveSaarthi
          </p>
          <h2 className="section-display-title mt-3 font-extrabold text-[#101D32]">
            Purpose-built for{" "}
            <span className="font-serif-accent font-normal italic text-[#176B87]">
              one
            </span>{" "}
            driving school
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            Unlike multi-school marketplaces, DriveSaarthi is a dedicated system
            for managing a single driving school&apos;s daily desk, fleet,
            training courses, and RTO licence tracking without unnecessary
            complexity.
          </p>

          <div className="mt-8 rounded-xl border border-slate-200 bg-[#F5F7FA] p-5">
            <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-slate-500">
              Training Course Fee Structure
            </h3>
            <ul className="mt-3 divide-y divide-slate-200/80 text-sm">
              {COURSE_SUMMARY.map((c) => (
                <li
                  key={c.name}
                  className="flex flex-wrap items-baseline justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                >
                  <div>
                    <span className="font-heading font-bold text-[#101D32]">
                      {c.name}
                    </span>
                    <p className="text-xs text-slate-600">{c.detail}</p>
                  </div>
                  <span className="font-display font-bold tabular-nums text-[#176B87]">
                    {c.fee}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 border-t border-slate-200/80 pt-3 text-xs text-slate-500">
              Government / RTO fees are always shown separately from school
              tuition. Course fees are configurable by the school owner.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
