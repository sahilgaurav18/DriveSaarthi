"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Mail } from "lucide-react";
import { AuthAlert } from "@/components/auth/AuthAlert";
import { AuthButton } from "@/components/auth/AuthButton";
import { AuthInput } from "@/components/auth/AuthInput";
import { AuthShell } from "@/components/auth/AuthShell";
import { PasswordInput } from "@/components/auth/PasswordInput";
import {
  AuthServiceError,
  DEMO_ACCOUNTS,
  getDashboardPathForRole,
  loginUser,
} from "@/services/auth.service";

export default function LoginPage() {
  const router = useRouter();
  const isSubmittingRef = useRef(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const validate = () => {
    const next: { email?: string; password?: string } = {};
    if (!email.trim()) {
      next.email = "Email address is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = "Enter a valid email address.";
    }
    if (!password) {
      next.password = "Password is required.";
    } else if (password.length < 6) {
      next.password = "Password must be at least 6 characters.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;

    setFormError(null);
    setSuccessMsg(null);
    if (!validate()) return;

    isSubmittingRef.current = true;
    setLoading(true);
    try {
      const res = await loginUser({ email, password, rememberMe });
      const target = getDashboardPathForRole(res.user.role);
      const roleLabel = res.user.role.charAt(0).toUpperCase() + res.user.role.slice(1);
      setSuccessMsg(`${res.message} Redirecting to ${roleLabel} Dashboard...`);
      setTimeout(() => {
        router.replace(target);
      }, 450);
    } catch (err) {
      isSubmittingRef.current = false;
      setLoading(false);
      if (err instanceof AuthServiceError) {
        setFormError(err.message);
      } else {
        setFormError("Unable to sign in right now. Please try again.");
      }
    }
  };

  const fillDemo = (demoEmail: string, demoPassword: string) => {
    if (loading) return;
    setEmail(demoEmail);
    setPassword(demoPassword);
    setErrors({});
    setFormError(null);
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to your DriveSaarthi account to access your dashboard."
      footer={
        <p className="text-center text-sm text-slate-600">
          Already enrolled in the driving school?{" "}
          <Link
            href="/auth/student-signup"
            className="font-semibold text-[#176B87] hover:underline"
          >
            Student Signup
          </Link>
        </p>
      }
    >
      <div className="space-y-5">
        {formError && <AuthAlert tone="error">{formError}</AuthAlert>}
        {successMsg && <AuthAlert tone="success">{successMsg}</AuthAlert>}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <AuthInput
            id="login-email"
            label="Email address"
            type="email"
            icon={Mail}
            autoComplete="email"
            placeholder="owner@firstgear.in"
            disabled={loading}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (errors.email) setErrors((p) => ({ ...p, email: undefined }));
            }}
            error={errors.email}
          />

          <PasswordInput
            id="login-password"
            label="Password"
            autoComplete="current-password"
            placeholder="Enter your password"
            disabled={loading}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (errors.password) setErrors((p) => ({ ...p, password: undefined }));
            }}
            error={errors.password}
          />

          <div className="flex items-center justify-between gap-2 text-sm">
            <label className="flex cursor-pointer items-center gap-2 text-slate-600">
              <input
                type="checkbox"
                checked={rememberMe}
                disabled={loading}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-[#176B87]"
              />
              <span>Remember me</span>
            </label>
            <Link
              href="/auth/forgot-password"
              className="font-semibold text-[#176B87] hover:underline"
            >
              Forgot password?
            </Link>
          </div>

          <AuthButton
            type="submit"
            loading={loading}
            loadingText={successMsg ? "Redirecting..." : "Signing in..."}
          >
            <span>Login</span>
            <ArrowRight className="h-4 w-4" />
          </AuthButton>
        </form>

        {/* Mock preview account shortcuts */}
        <div className="rounded-lg border border-slate-200 bg-[#F5F7FA] p-4">
          <p className="font-heading text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Demo Login Accounts (Password: Password123)
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.id}
                type="button"
                disabled={loading}
                onClick={() => fillDemo(acc.email, acc.password)}
                className="cursor-pointer rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold capitalize text-[#101D32] transition-colors hover:border-[#176B87] hover:bg-[#176B87]/5 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {acc.role}
              </button>
            ))}
          </div>
        </div>
      </div>
    </AuthShell>
  );
}
