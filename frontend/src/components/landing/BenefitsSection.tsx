import React from "react";
import Image from "next/image";
import { Check } from "lucide-react";
import { BENEFITS } from "./data";

export function BenefitsSection() {
  return (
    <section className="border-t border-slate-200/80 bg-[#F5F7FA] py-20 sm:py-24">
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:gap-16 lg:px-8">
        <div className="lg:col-span-5">
          <p className="font-heading text-xs font-bold uppercase tracking-[0.14em] text-[#176B87]">
            Practical Benefits
          </p>
          <h2 className="section-display-title mt-3 font-extrabold text-[#101D32]">
            Fewer missed details,{" "}
            <span className="font-serif-accent font-normal italic text-[#176B87]">
              smoother
            </span>{" "}
            days
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            Designed around the real workflow of a busy front desk, morning
            training batches, and vehicle upkeep.
          </p>

          <ul className="mt-8 space-y-4">
            {BENEFITS.map((b) => (
              <li key={b.title} className="flex items-start gap-3">
                <Check
                  className="mt-1 h-4 w-4 shrink-0 text-[#176B87]"
                  strokeWidth={2.25}
                  aria-hidden="true"
                />
                <div>
                  <h3 className="font-heading text-sm font-bold text-[#101D32]">
                    {b.title}
                  </h3>
                  <p className="text-sm text-slate-600">{b.description}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-7">
          <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-slate-200 bg-white">
            <Image
              src="/images/about-lesson.jpg"
              alt="Driving instructor reviewing lesson plan with a learner beside a training car"
              fill
              quality={78}
              sizes="(min-width: 1024px) 28vw, (min-width: 640px) 50vw, 100vw"
              className="object-cover"
            />
          </div>
          <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-slate-200 bg-white sm:mt-8">
            <Image
              src="/images/fleet-car.jpg"
              alt="Clean compact hatchback used for driving school training lessons"
              fill
              quality={78}
              sizes="(min-width: 1024px) 28vw, (min-width: 640px) 50vw, 100vw"
              className="object-cover"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

