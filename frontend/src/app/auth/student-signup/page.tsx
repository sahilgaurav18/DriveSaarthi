"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, CheckCircle2, KeyRound, Mail } from "lucide-react";
import { AuthAlert } from "@/components/auth/AuthAlert";
import { AuthButton } from "@/components/auth/AuthButton";
import { AuthInput } from "@/components/auth/AuthInput";
import { AuthShell } from "@/components/auth/AuthShell";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { activateStudentAccount, AuthServiceError } from "@/services/auth.service";

function StudentActivationForm() {
  const params = useSearchParams();
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const queryToken = params.get("token");
    if (queryToken) {
      setToken(queryToken);
    }
  }, [params]);

  const validate = () => {
    const next: Record<string, string> = {};
    if (token.trim().length < 16) {
      next.token = "Enter the invitation token provided by your driving school.";
    }
    if (password.length < 8) {
      next.password = "Use at least 8 characters.";
    } else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      next.password = "Include both letters and numbers.";
    }
    if (confirmPassword !== password) {
      next.confirmPassword = "Passwords do not match.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!validate()) return;

    setLoading(true);
    try {
      const res = await activateStudentAccount({ token: token.trim(), password });
      setSuccessMsg(res.message);
      setToken("");
      setPassword("");
      setConfirmPassword("");
    } catch (err) {
      setFormError(
        err instanceof AuthServiceError
          ? err.message
          : "Unable to activate account right now. Please contact your driving school."
      );
    } finally {
      setLoading(false);
    }
  };

  if (successMsg) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-[#176B87]/25 bg-[#176B87]/5 p-6 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-[#176B87]" />
          <h2 className="mt-3 font-heading text-base font-bold text-[#101D32]">
            Student account activated
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{successMsg}</p>
        </div>
        <Link
          href="/auth/login"
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#101D32] font-heading text-sm font-bold text-white hover:bg-[#176B87]"
        >
          <span>Continue to Login</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <AuthAlert tone="info">
        Use the single-use invitation link or token issued by your driving school
        front desk. Activation links securely to your existing admission without
        creating duplicate records.
      </AuthAlert>

      {formError && <AuthAlert tone="error">{formError}</AuthAlert>}

      <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
        <AuthInput
          id="invite-token"
          label="Invitation Token"
          type="text"
          icon={KeyRound}
          placeholder="Paste your invitation token"
          disabled={loading}
          value={token}
          onChange={(e) => {
            setToken(e.target.value);
            if (errors.token) setErrors((p) => ({ ...p, token: "" }));
          }}
          error={errors.token}
        />

        <PasswordInput
          id="st-password"
          label="Create Password"
          autoComplete="new-password"
          placeholder="Min 8 chars, letters & numbers"
          disabled={loading}
          showStrength
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (errors.password) setErrors((p) => ({ ...p, password: "" }));
          }}
          error={errors.password}
        />

        <PasswordInput
          id="st-confirm"
          label="Confirm Password"
          autoComplete="new-password"
          placeholder="Re-enter password"
          disabled={loading}
          value={confirmPassword}
          onChange={(e) => {
            setConfirmPassword(e.target.value);
            if (errors.confirmPassword) setErrors((p) => ({ ...p, confirmPassword: "" }));
          }}
          error={errors.confirmPassword}
        />

        <AuthButton
          type="submit"
          loading={loading}
          loadingText="Activating account..."
        >
          <span>Activate Student Account</span>
          <ArrowRight className="h-4 w-4" />
        </AuthButton>
      </form>

      <p className="flex items-start gap-2 rounded-lg border border-slate-200 bg-[#F5F7FA] px-3 py-2.5 text-[11px] leading-relaxed text-slate-600">
        <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#176B87]" />
        <span>
          Don&apos;t have an invitation yet? Ask your driving school Owner or
          Staff to open your student record and generate an activation link.
        </span>
      </p>
    </div>
  );
}

export default function StudentSignupPage() {
  return (
    <AuthShell
      title="Activate Student Portal"
      subtitle="Link your login securely to your existing driving school admission record."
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
      <Suspense
        fallback={
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
            Loading activation form...
          </div>
        }
      >
        <StudentActivationForm />
      </Suspense>
    </AuthShell>
  );
}
