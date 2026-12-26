"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2 } from "lucide-react";
import { AuthAlert } from "@/components/auth/AuthAlert";
import { AuthButton } from "@/components/auth/AuthButton";
import { AuthShell } from "@/components/auth/AuthShell";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { AuthServiceError, resetPassword } from "@/services/auth.service";

function ResetPasswordForm() {
  const params = useSearchParams();
  const [token, setToken] = useState<string>("");
  const [checkedUrl, setCheckedUrl] = useState(false);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<{ password?: string; confirmPassword?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    let found = params.get("token") ?? "";
    if (!found && typeof window !== "undefined" && window.location.hash) {
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const hashToken = hashParams.get("access_token");
      if (hashToken) {
        found = hashToken;
        // Clear sensitive recovery token from browser history/address bar immediately.
        window.history.replaceState(null, "", window.location.pathname);
      }
    }
    setToken(found);
    setCheckedUrl(true);
  }, [params]);

  const validate = () => {
    const next: { password?: string; confirmPassword?: string } = {};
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
    if (!token) {
      setFormError("Missing or expired recovery link. Please request a new password reset.");
      return;
    }
    if (!validate()) return;

    setLoading(true);
    try {
      const res = await resetPassword({ token, password });
      setToken("");
      setSuccessMsg(res.message);
    } catch (err) {
      if (err instanceof AuthServiceError) {
        setFormError(err.message);
      } else {
        setFormError("Unable to reset password. Please request a new link.");
      }
    } finally {
      setLoading(false);
    }
  };

  if (successMsg) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-[#176B87]/25 bg-[#176B87]/5 p-6 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-[#176B87]" />
          <p className="mt-3 font-heading text-sm font-bold text-[#101D32]">
            Password updated
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">{successMsg}</p>
        </div>
        <Link
          href="/auth/login"
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#101D32] px-5 font-heading text-sm font-bold text-white transition-colors hover:bg-[#176B87]"
        >
          <span>Continue to Login</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  if (checkedUrl && !token) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-center">
          <AlertTriangle className="mx-auto h-9 w-9 text-amber-600" />
          <p className="mt-2.5 font-heading text-sm font-bold text-[#101D32]">
            Recovery link required
          </p>
          <p className="mt-1 text-xs leading-relaxed text-amber-900">
            Open the password reset link sent to your email address, or request a
            new recovery email below.
          </p>
        </div>
        <Link
          href="/auth/forgot-password"
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#101D32] px-5 font-heading text-sm font-bold text-white hover:bg-[#176B87]"
        >
          <span>Request Reset Link</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {formError && <AuthAlert tone="error">{formError}</AuthAlert>}

      <PasswordInput
        id="new-password"
        label="New password"
        autoComplete="new-password"
        placeholder="Min 8 chars, letters & numbers"
        disabled={loading}
        value={password}
        showStrength
        onChange={(e) => {
          setPassword(e.target.value);
          if (errors.password) setErrors((p) => ({ ...p, password: undefined }));
        }}
        error={errors.password}
      />

      <PasswordInput
        id="confirm-new-password"
        label="Confirm new password"
        autoComplete="new-password"
        placeholder="Re-enter your new password"
        disabled={loading}
        value={confirmPassword}
        onChange={(e) => {
          setConfirmPassword(e.target.value);
          if (errors.confirmPassword) {
            setErrors((p) => ({ ...p, confirmPassword: undefined }));
          }
        }}
        error={errors.confirmPassword}
      />

      <AuthButton
        type="submit"
        loading={loading}
        loadingText="Updating password..."
      >
        <span>Reset password</span>
        <ArrowRight className="h-4 w-4" />
      </AuthButton>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthShell
      title="Set a new password"
      subtitle="Choose a strong password to keep your DriveSaarthi account secure."
      image="/images/training-ground.jpg"
      footer={
        <p className="text-center">
          <Link
            href="/auth/login"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#176B87] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Login</span>
          </Link>
        </p>
      }
    >
      <Suspense
        fallback={
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
            Loading reset form...
          </div>
        }
      >
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
