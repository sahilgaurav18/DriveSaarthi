"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Mail } from "lucide-react";
import { AuthAlert } from "@/components/auth/AuthAlert";
import { AuthButton } from "@/components/auth/AuthButton";
import { AuthInput } from "@/components/auth/AuthInput";
import { AuthShell } from "@/components/auth/AuthShell";
import { AuthServiceError, requestPasswordReset } from "@/services/auth.service";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ message: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
    if (!trimmed) {
      setError("Enter your registered email address.");
      return;
    }
    if (!isEmail) {
      setError("Enter a valid email address.");
      return;
    }
    setError(undefined);
    setFormError(null);
    setLoading(true);
    try {
      const res = await requestPasswordReset({ email: trimmed });
      setResult(res);
    } catch (err) {
      if (err instanceof AuthServiceError) {
        setFormError(err.message);
      } else {
        setFormError("Unable to send reset link right now. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Forgot your password?"
      subtitle="Enter your registered email address and we'll send you a link to reset your password."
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
      {result ? (
        <div className="space-y-4">
          <AuthAlert tone="success">{result.message}</AuthAlert>
          <p className="rounded-lg border border-slate-200 bg-[#F5F7FA] px-4 py-3 text-xs leading-relaxed text-slate-600">
            Check your inbox (and spam folder) for the recovery link sent to{" "}
            <strong>{email.trim().toLowerCase()}</strong>.
          </p>
          <Link
            href="/auth/login"
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#101D32] px-5 font-heading text-sm font-bold text-white transition-colors hover:bg-[#176B87]"
          >
            <span>Return to Login</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <AuthButton
            type="button"
            variant="secondary"
            onClick={() => setResult(null)}
          >
            Try another email
          </AuthButton>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          {formError && <AuthAlert tone="error">{formError}</AuthAlert>}

          <AuthInput
            id="forgot-email"
            label="Email address"
            type="email"
            icon={Mail}
            autoComplete="email"
            placeholder="owner@yourdrivingschool.in"
            disabled={loading}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (error) setError(undefined);
            }}
            error={error}
          />

          <AuthButton
            type="submit"
            loading={loading}
            loadingText="Sending reset link..."
          >
            <span>Send reset link</span>
            <ArrowRight className="h-4 w-4" />
          </AuthButton>
        </form>
      )}
    </AuthShell>
  );
}
