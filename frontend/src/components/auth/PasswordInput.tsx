"use client";

import React, { useState } from "react";
import { Eye, EyeOff, Lock } from "lucide-react";

interface PasswordInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  id: string;
  label: string;
  error?: string;
  showStrength?: boolean;
}

function getPasswordStrength(value: string): { label: string; score: number; color: string } {
  if (!value) return { label: "", score: 0, color: "bg-slate-200" };
  let score = 0;
  if (value.length >= 8) score += 1;
  if (/[A-Z]/.test(value)) score += 1;
  if (/\d/.test(value)) score += 1;
  if (/[^A-Za-z0-9]/.test(value)) score += 1;

  if (score <= 1) return { label: "Weak", score: 1, color: "bg-rose-400" };
  if (score === 2) return { label: "Fair", score: 2, color: "bg-[#F2A541]" };
  if (score === 3) return { label: "Good", score: 3, color: "bg-[#176B87]" };
  return { label: "Strong", score: 4, color: "bg-teal-600" };
}

export function PasswordInput({
  id,
  label,
  error,
  showStrength = false,
  value,
  className = "",
  ...props
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const strength = showStrength ? getPasswordStrength(String(value ?? "")) : null;

  return (
    <div>
      <label
        htmlFor={id}
        className="block font-heading text-xs font-bold text-[#101D32]"
      >
        {label}
      </label>
      <div className="relative mt-1.5">
        <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`h-10 w-full rounded-lg border bg-white pl-9 pr-10 text-sm text-[#101D32] placeholder:text-slate-400 outline-none transition-colors focus:ring-2 ${
            error
              ? "border-rose-400 focus:border-rose-500 focus:ring-rose-100"
              : "border-slate-300 focus:border-[#176B87] focus:ring-[#176B87]/15"
          } ${className}`}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? "Hide password" : "Show password"}
          className="absolute right-2.5 top-2.5 cursor-pointer rounded p-0.5 text-slate-400 transition-colors hover:text-[#101D32] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#176B87]"
        >
          {visible ? (
            <EyeOff className="h-4 w-4" strokeWidth={1.75} />
          ) : (
            <Eye className="h-4 w-4" strokeWidth={1.75} />
          )}
        </button>
      </div>

      {showStrength && strength && strength.score > 0 && (
        <div className="mt-2">
          <div className="grid grid-cols-4 gap-1.5">
            {[1, 2, 3, 4].map((step) => (
              <span
                key={step}
                className={`h-1 rounded-full transition-colors ${
                  step <= strength.score ? strength.color : "bg-slate-200"
                }`}
              />
            ))}
          </div>
          <p className="mt-1 text-[11px] font-medium text-slate-500">
            Password strength: <span className="font-semibold text-[#101D32]">{strength.label}</span>
          </p>
        </div>
      )}

      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs font-medium text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}
