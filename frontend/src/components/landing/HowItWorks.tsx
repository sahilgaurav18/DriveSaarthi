import React from "react";
import { HOW_IT_WORKS_STEPS } from "./data";

export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      className="scroll-mt-20 border-y border-slate-200/80 bg-[#F5F7FA] py-20 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="font-heading text-xs font-bold uppercase tracking-[0.14em] text-[#176B87]">
            How It Works
          </p>
          <h2 className="section-display-title mt-3 font-extrabold text-[#101D32]">
            From admission to{" "}
            <span className="font-serif-accent font-normal italic text-[#176B87]">
              completion
            </span>
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            One straightforward workflow guiding every learner from registration
            through driving licence tracking.
          </p>
        </div>

        <ol className="mt-12 grid grid-cols-1 gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {HOW_IT_WORKS_STEPS.map((item) => (
            <li
              key={item.step}
              className="border-t-2 border-slate-200 pt-5 transition-colors hover:border-[#176B87]"
            >
              <span className="font-display text-sm font-bold text-[#176B87]">
                {item.step}
              </span>
              <h3 className="mt-2 font-heading text-lg font-bold text-[#101D32]">
                {item.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                {item.description}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
