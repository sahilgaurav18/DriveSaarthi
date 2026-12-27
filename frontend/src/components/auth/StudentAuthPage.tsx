"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Mail, Phone, UserRound } from "lucide-react";
import { AuthAlert } from "@/components/auth/AuthAlert";
import { AuthButton } from "@/components/auth/AuthButton";
import { AuthInput } from "@/components/auth/AuthInput";
import { AuthShell } from "@/components/auth/AuthShell";
import { PasswordInput } from "@/components/auth/PasswordInput";
import {
  AuthServiceError,
  getDashboardPathForRole,
  loginUser,
  registerStudent,
} from "@/services/auth.service";

type AuthMode = "login" | "signup";

interface StudentAuthPageProps {
  initialMode?: AuthMode;
}

export function StudentAuthPage({ initialMode = "login" }: StudentAuthPageProps) {
  const router = useRouter();
  const submitting = useRef(false);
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    const hadLegacyToken = url.searchParams.has("token");
    url.searchParams.delete("token");
    const hashParams = new URLSearchParams(url.hash.slice(1));
    const emailVerified =
      hashParams.get("type") === "signup" && hashParams.has("access_token");
    if (emailVerified) url.hash = "";
    if (hadLegacyToken || emailVerified) {
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    }
    if (emailVerified) {
      setMessage("Your email is verified. Sign in to continue; school access is available after enrollment approval.");
    }
  }, []);

  const chooseMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrors({});
    setFormError(null);
    setMessage(null);
  };

  const validate = () => {
    const next: Record<string, string> = {};
    if (mode === "signup" && fullName.trim().length < 2) {
      next.fullName = "Enter your full name.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = "Enter a valid email address.";
    }
    if (mode === "signup" && !/^\+?[0-9][0-9\-\s]{6,28}[0-9]$/.test(phone.trim())) {
      next.phone = "Enter a valid mobile number.";
    }
    if (!password) {
      next.password = "Password is required.";
    } else if (
      mode === "signup" &&
      (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password))
    ) {
      next.password = "Use at least 8 characters and include letters and numbers.";
    }
    if (mode === "signup" && confirmPassword !== password) {
      next.confirmPassword = "Passwords do not match.";
    }
    if (mode === "signup" && !termsAccepted) {
      next.terms = "Accept the terms and conditions to create an account.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting.current || !validate()) return;
    submitting.current = true;
    setLoading(true);
    setFormError(null);
    setMessage(null);

    try {
      if (mode === "signup") {
        const result = await registerStudent({
          fullName,
          email,
          phone,
          password,
          termsAccepted,
        });
        setMessage(result.message);
        setPassword("");
        setConfirmPassword("");
      } else {
        const result = await loginUser(
          { email, password, rememberMe },
          "student"
        );
        setMessage("Signed in successfully. Opening your Student Portal...");
        window.setTimeout(() => {
          router.replace(getDashboardPathForRole(result.user.role));
        }, 350);
      }
    } catch (error) {
      setFormError(
        error instanceof AuthServiceError
          ? error.message
          : mode === "signup"
            ? "Unable to create your account right now. Please try again."
            : "Unable to sign in right now. Please try again."
      );
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Student Portal"
      subtitle={
        mode === "login"
          ? "Sign in to view your driving lessons, progress, and school updates."
          : "Create an account with your email and mobile number. Existing admissions can link after email verification."
      }
      image="/images/fleet-car.jpg"
      footer={
        <p className="text-center text-xs leading-relaxed text-slate-500">
          Student access is enabled after email verification and school enrollment approval.
        </p>
      }
    >
      <div className="space-y-5">
        <div
          className="grid grid-cols-2 rounded-xl bg-slate-100 p-1"
          role="tablist"
          aria-label="Student account access"
        >
          {(["login", "signup"] as const).map((item) => (
            <button
              key={item}
              type="button"
              id={`student-tab-${item}`}
              role="tab"
              aria-selected={mode === item}
              aria-controls="student-auth-panel"
              onClick={() => chooseMode(item)}
              className={`h-10 rounded-lg text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#176B87] ${
                mode === item
                  ? "bg-white text-[#101D32] shadow-sm"
                  : "text-slate-500 hover:text-[#101D32]"
              }`}
            >
              {item === "login" ? "LOGIN" : "SIGN UP"}
            </button>
          ))}
        </div>

        {formError && <AuthAlert tone="error">{formError}</AuthAlert>}
        {message && <AuthAlert tone="success">{message}</AuthAlert>}

        <form
          id="student-auth-panel"
          role="tabpanel"
          aria-labelledby={`student-tab-${mode}`}
          onSubmit={handleSubmit}
          noValidate
          className="space-y-4"
        >
          {mode === "signup" && (
            <>
              <AuthInput
                id="student-full-name"
                label="Full name"
                icon={UserRound}
                required
                autoComplete="name"
                placeholder="Your full name"
                disabled={loading}
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                error={errors.fullName}
              />
              <AuthInput
                id="student-phone"
                label="Mobile number"
                type="tel"
                icon={Phone}
                required
                autoComplete="tel"
                placeholder="+91 98765 43210"
                disabled={loading}
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                error={errors.phone}
              />
            </>
          )}

          <AuthInput
            id="student-email"
            label="Email address"
            type="email"
            icon={Mail}
            required
            autoComplete="email"
            placeholder="you@example.com"
            disabled={loading}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            error={errors.email}
          />

          <PasswordInput
            id="student-password"
            label="Password"
            required
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            placeholder={mode === "login" ? "Enter your password" : "At least 8 characters"}
            disabled={loading}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={errors.password}
            showStrength={mode === "signup"}
          />

          {mode === "signup" && (
            <>
              <PasswordInput
                id="student-confirm-password"
                label="Confirm password"
                required
                autoComplete="new-password"
                placeholder="Re-enter your password"
                disabled={loading}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                error={errors.confirmPassword}
              />
              <div>
                <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-slate-600">
                  <input
                    type="checkbox"
                    required
                    checked={termsAccepted}
                    disabled={loading}
                    onChange={(event) => setTermsAccepted(event.target.checked)}
                    aria-invalid={Boolean(errors.terms)}
                    aria-describedby={errors.terms ? "student-terms-error" : undefined}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[#176B87]"
                  />
                  <span>I accept the terms and conditions.</span>
                </label>
                {errors.terms && (
                  <p id="student-terms-error" className="mt-1 text-xs font-medium text-rose-600">
                    {errors.terms}
                  </p>
                )}
              </div>
            </>
          )}

          {mode === "login" && (
            <div className="flex items-center justify-between gap-3 text-sm">
              <label className="flex cursor-pointer items-center gap-2 text-slate-600">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  disabled={loading}
                  onChange={(event) => setRememberMe(event.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-[#176B87]"
                />
                <span>Remember me</span>
              </label>
              <Link
                href="/student/forgot-password"
                className="font-semibold text-[#176B87] hover:underline"
              >
                Forgot password?
              </Link>
            </div>
          )}

          <AuthButton
            type="submit"
            loading={loading}
            loadingText={mode === "signup" ? "Creating account..." : "Signing in..."}
          >
            <span>{mode === "signup" ? "Create Account" : "Sign In"}</span>
            <ArrowRight className="h-4 w-4" />
          </AuthButton>
        </form>

        {mode === "signup" && message && (
          <button
            type="button"
            onClick={() => chooseMode("login")}
            className="w-full text-center text-sm font-semibold text-[#176B87] hover:underline"
          >
            Return to Student Login
          </button>
        )}
      </div>
    </AuthShell>
  );
}
