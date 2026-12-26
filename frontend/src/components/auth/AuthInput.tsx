import React from "react";

interface AuthInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  error?: string;
  hint?: string;
}

export function AuthInput({
  id,
  label,
  icon: Icon,
  error,
  hint,
  className = "",
  ...props
}: AuthInputProps) {
  return (
    <div>
      <label
        htmlFor={id}
        className="block font-heading text-xs font-bold text-[#101D32]"
      >
        {label}
      </label>
      <div className="relative mt-1.5">
        {Icon && (
          <Icon className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
        )}
        <input
          id={id}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`h-10 w-full rounded-lg border bg-white text-sm text-[#101D32] placeholder:text-slate-400 outline-none transition-colors focus:ring-2 ${
            Icon ? "pl-9 pr-3" : "px-3"
          } ${
            error
              ? "border-rose-400 focus:border-rose-500 focus:ring-rose-100"
              : "border-slate-300 focus:border-[#176B87] focus:ring-[#176B87]/15"
          } ${className}`}
          {...props}
        />
      </div>
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-xs font-medium text-rose-600">
          {error}
        </p>
      ) : (
        hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>
      )}
    </div>
  );
}
