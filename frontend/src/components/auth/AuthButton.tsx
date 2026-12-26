import React from "react";
import { Loader2 } from "lucide-react";

interface AuthButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  loadingText?: string;
  variant?: "primary" | "secondary";
}

export function AuthButton({
  loading = false,
  loadingText = "Please wait...",
  variant = "primary",
  className = "",
  disabled,
  children,
  ...props
}: AuthButtonProps) {
  const style =
    variant === "primary"
      ? "bg-[#101D32] text-white hover:bg-[#176B87] focus-visible:ring-[#176B87]"
      : "border border-slate-300 bg-white text-[#101D32] hover:bg-[#F5F7FA] focus-visible:ring-[#176B87]";

  return (
    <button
      disabled={disabled || loading}
      className={`group inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg px-5 font-heading text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-65 ${style} ${className}`}
      {...props}
    >
      {loading ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>{loadingText}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}
