"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Mail,
  Phone,
  ShieldCheck,
  User,
} from "lucide-react";
import { AuthAlert } from "@/components/auth/AuthAlert";
import { AuthButton } from "@/components/auth/AuthButton";
import { AuthInput } from "@/components/auth/AuthInput";
import { AuthShell } from "@/components/auth/AuthShell";
import { PasswordInput } from "@/components/auth/PasswordInput";

type SignupState =
  | "form"
  | "admission-not-found"
  | "verification-pending"
  | "activation-pending"
  | "success"
  | "failed";

interface MatchedAdmission {
  id: string;
  name: string;
  course: string;
  maskedPhone: string;
  maskedEmail: string;
}

function maskPhone(phone: string): string {
  return phone.length >= 4 ? `••••••${phone.slice(-4)}` : "••••";
}

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return "••••";
  return `${local.slice(0, 2)}•••@${domain}`;
}

export default function StudentSignupPage() {
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [state, setState] = useState<SignupState>("form");
  const [matched, setMatched] = useState<MatchedAdmission | null>(null);
  const [otpInput, setOtpInput] = useState("");
  const [otpNote, setOtpNote] = useState<string | null>(null);

  const clearErr = (k: string) => {
    if (errors[k]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[k];
        return next;
      });
    }
  };

  const validate = () => {
    const next: Record<string, string> = {};
    if (fullName.trim().length < 2) next.fullName = "Enter your full name.";
    const digits = phone.replace(/\D/g, "");
    if (!/^\d{10}$/.test(digits)) {
      next.phone = "Enter your 10-digit registered mobile number.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = "Enter your registered email address.";
    }
    if (password.length < 8) {
      next.password = "Use at least 8 characters.";
    } else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      next.password = "Include both letters and numbers.";
    }
    if (confirmPassword !== password) {
      next.confirmPassword = "Passwords do not match.";
    }
    if (!acceptTerms) {
      next.terms = "Please accept the terms and conditions.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    try {
      const digits = phone.replace(/\D/g, "");
      const normEmail = email.trim().toLowerCase();

      // Match against existing student admissions WITHOUT creating duplicates
      // and WITHOUT storing any plaintext password anywhere.
      const { loadOwnerState, saveOwnerState } = await import(
        "@/services/owner-mock.service"
      );
      const store = loadOwnerState();
      const admission = store.students.find(
        (s) =>
          s.phone.replace(/\D/g, "") === digits ||
          (s.email && s.email.trim().toLowerCase() === normEmail)
      );

      if (!admission) {
        setState("admission-not-found");
        return;
      }

      // Mark the existing admission record as "Verification Pending" only
      // (password is deliberately discarded — never persisted in localStorage!)
      saveOwnerState({
        ...store,
        students: store.students.map((s) =>
          s.id === admission.id
            ? { ...s, accountStatus: "Verification Pending" }
            : s
        ),
      });

      setMatched({
        id: admission.id,
        name: admission.name,
        course: admission.course,
        maskedPhone: maskPhone(digits),
        maskedEmail: maskEmail(normEmail),
      });
      setPassword("");
      setConfirmPassword("");
      setState("verification-pending");
    } catch {
      setState("failed");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCheck = (e: React.FormEvent) => {
    e.preventDefault();
    setOtpNote(null);
    if (!/^\d{4,6}$/.test(otpInput.trim())) {
      setOtpNote("Enter the 4–6 digit verification code sent to your contact.");
      return;
    }
    // We intentionally do NOT fake OTP verification or grant dashboard access.
    setState("activation-pending");
  };

  return (
    <AuthShell
      title="Student Signup"
      subtitle="Activate your student portal using the mobile number and email registered at admission."
      image="/images/fleet-car.jpg"
      footer={
        <p className="text-center text-sm text-slate-600">
          Already activated your account?{" "}
          <Link href="/auth/login" className="font-semibold text-[#176B87] hover:underline">
            Login
          </Link>
        </p>
      }
    >
      {state === "form" && (
        <div className="space-y-4">
          <AuthAlert tone="info">
            Only students with an existing driving school admission record can
            register. No duplicate profile is created.
          </AuthAlert>

          <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
            <AuthInput
              id="st-name"
              label="Full Name"
              icon={User}
              placeholder="As registered at admission"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                clearErr("fullName");
              }}
              error={errors.fullName}
            />

            <AuthInput
              id="st-phone"
              label="Registered Mobile Number"
              type="tel"
              icon={Phone}
              placeholder="10-digit mobile number"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                clearErr("phone");
              }}
              error={errors.phone}
            />

            <AuthInput
              id="st-email"
              label="Registered Email Address"
              type="email"
              icon={Mail}
              placeholder="student@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                clearErr("email");
              }}
              error={errors.email}
            />

            <PasswordInput
              id="st-password"
              label="Create Password"
              autoComplete="new-password"
              placeholder="Min 8 chars, letters & numbers"
              showStrength
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearErr("password");
              }}
              error={errors.password}
            />

            <PasswordInput
              id="st-confirm"
              label="Confirm Password"
              autoComplete="new-password"
              placeholder="Re-enter password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                clearErr("confirmPassword");
              }}
              error={errors.confirmPassword}
            />

            <div>
              <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-slate-600">
                <input
                  type="checkbox"
                  checked={acceptTerms}
                  onChange={(e) => {
                    setAcceptTerms(e.target.checked);
                    clearErr("terms");
                  }}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-[#176B87]"
                />
                <span>
                  I agree to the driving school&apos;s Terms &amp; Conditions
                  and confirm this admission belongs to me.
                </span>
              </label>
              {errors.terms && (
                <p className="mt-1 text-xs font-medium text-rose-600">{errors.terms}</p>
              )}
            </div>

            <AuthButton
              type="submit"
              loading={loading}
              loadingText="Checking admission..."
            >
              <span>Create Student Account</span>
              <ArrowRight className="h-4 w-4" />
            </AuthButton>
          </form>
        </div>
      )}

      {state === "admission-not-found" && (
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-center">
            <AlertTriangle className="mx-auto h-9 w-9 text-amber-600" />
            <h2 className="mt-2.5 font-heading text-base font-bold text-[#101D32]">
              Admission Not Found
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-amber-900">
              We could not match your mobile number or email to an active
              driving school admission. Please verify your details or contact
              the driving school front desk to complete enrollment first.
            </p>
          </div>
          <AuthButton type="button" onClick={() => setState("form")}>
            <ArrowLeft className="h-4 w-4" />
            <span>Try Different Details</span>
          </AuthButton>
        </div>
      )}

      {state === "verification-pending" && matched && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#176B87]/25 bg-[#176B87]/5 p-5">
            <div className="flex items-center gap-2 text-[#176B87]">
              <ShieldCheck className="h-5 w-5" />
              <h2 className="font-heading text-sm font-bold text-[#101D32]">
                Admission Matched — Verification Pending
              </h2>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Matched admission <strong className="font-mono text-[#101D32]">{matched.id}</strong>{" "}
              for <strong>{matched.name}</strong> ({matched.course}). Status on
              file updated to <strong>Verification Pending</strong>.
            </p>
            <p className="mt-2 text-[11px] text-slate-500">
              Registered contacts: {matched.maskedPhone} • {matched.maskedEmail}
            </p>
          </div>

          <AuthAlert tone="info">
            Backend OTP/email verification API is not connected in this frontend
            preview. Enter a code below only to preview the Activation Pending
            state — no automatic dashboard access is granted.
          </AuthAlert>

          <form onSubmit={handleVerifyCheck} className="space-y-3">
            <AuthInput
              id="otp-code"
              label="Verification Code (OTP)"
              placeholder="Enter 4–6 digit code"
              value={otpInput}
              onChange={(e) => {
                setOtpInput(e.target.value);
                setOtpNote(null);
              }}
              error={otpNote ?? undefined}
            />
            <AuthButton type="submit">
              <span>Verify Code</span>
              <ArrowRight className="h-4 w-4" />
            </AuthButton>
          </form>
        </div>
      )}

      {state === "activation-pending" && (
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-center">
            <Clock className="mx-auto h-9 w-9 text-amber-600" />
            <h2 className="mt-2.5 font-heading text-base font-bold text-[#101D32]">
              Account Activation Pending
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-amber-900">
              Your verification request is recorded. Because this frontend
              preview has no live OTP/auth backend, your password was not stored
              and Student Dashboard access cannot be activated automatically.
              Once the backend API is connected, you will log in via the common
              Login page.
            </p>
          </div>
          <Link
            href="/auth/login"
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#101D32] font-heading text-sm font-bold text-white hover:bg-[#176B87]"
          >
            <span>Go to Login</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}

      {state === "success" && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#176B87]/25 bg-[#176B87]/5 p-5 text-center">
            <CheckCircle2 className="mx-auto h-9 w-9 text-[#176B87]" />
            <h2 className="mt-2.5 font-heading text-base font-bold text-[#101D32]">
              Registration Successful
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Your student account is linked. Please sign in through the common
              Login page.
            </p>
          </div>
          <Link
            href="/auth/login"
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#101D32] font-heading text-sm font-bold text-white hover:bg-[#176B87]"
          >
            <span>Continue to Login</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}

      {state === "failed" && (
        <div className="space-y-4">
          <AuthAlert tone="error">
            Registration could not be completed right now. Please try again or
            contact the driving school front desk.
          </AuthAlert>
          <AuthButton type="button" onClick={() => setState("form")}>
            Try Again
          </AuthButton>
        </div>
      )}
    </AuthShell>
  );
}

