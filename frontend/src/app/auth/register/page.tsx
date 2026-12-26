"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Mail,
  MapPin,
  Phone,
  User,
} from "lucide-react";
import { AuthAlert } from "@/components/auth/AuthAlert";
import { AuthButton } from "@/components/auth/AuthButton";
import { AuthInput } from "@/components/auth/AuthInput";
import { AuthShell } from "@/components/auth/AuthShell";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { AuthServiceError, registerSchoolOwner } from "@/services/auth.service";

interface SignupErrors {
  schoolName?: string;
  ownerName?: string;
  email?: string;
  phone?: string;
  address?: string;
  password?: string;
  confirmPassword?: string;
  terms?: string;
}

export default function RegisterPage() {
  const router = useRouter();
  const isSubmittingRef = useRef(false);

  const [schoolName, setSchoolName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(false);

  const [errors, setErrors] = useState<SignupErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [pendingVerification, setPendingVerification] = useState<{
    email: string;
    schoolName: string;
    message: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);

  const clearFieldError = (key: keyof SignupErrors) => {
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const validate = () => {
    const next: SignupErrors = {};
    if (schoolName.trim().length < 2) {
      next.schoolName = "Enter your driving school name (min 2 characters).";
    }
    if (ownerName.trim().length < 2) {
      next.ownerName = "Enter the owner's full name.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = "Enter a valid business email address.";
    }
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 7 || digits.length > 15) {
      next.phone = "Enter a valid phone number (7–15 digits).";
    }
    if (address.trim().length < 5) {
      next.address = "Enter your driving school's business address.";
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
      next.terms = "Please accept the terms to continue.";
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
      const res = await registerSchoolOwner({
        schoolName,
        ownerName,
        email,
        phone: phone.replace(/\D/g, ""),
        address,
        city: city.trim() || undefined,
        password,
      });

      if (res.emailConfirmationRequired || !res.accessToken) {
        isSubmittingRef.current = false;
        setLoading(false);
        setPendingVerification({
          email: res.user.email,
          schoolName: res.user.schoolName,
          message: res.message,
        });
        return;
      }

      setSuccessMsg(`${res.message} Redirecting to Owner Dashboard...`);
      setTimeout(() => {
        router.replace("/owner/dashboard");
      }, 500);
    } catch (err) {
      isSubmittingRef.current = false;
      setLoading(false);
      if (err instanceof AuthServiceError) {
        setFormError(err.message);
      } else {
        setFormError("Unable to create account right now. Please try again.");
      }
    }
  };

  return (
    <AuthShell
      title="Create Account"
      subtitle="Register the driving school owner account to access your DriveSaarthi workspace."
      image="/images/fleet-car.jpg"
      footer={
        <p className="text-center text-sm text-slate-600">
          Already have an account?{" "}
          <Link
            href="/auth/login"
            className="font-semibold text-[#176B87] hover:underline"
          >
            Login
          </Link>
        </p>
      }
    >
      {pendingVerification ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#176B87]/25 bg-[#176B87]/5 p-6 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-[#176B87]" />
            <p className="mt-3 font-heading text-base font-bold text-[#101D32]">
              Verify your email to continue
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              {pendingVerification.message}
            </p>
            <p className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
              We created <strong>{pendingVerification.schoolName}</strong> and sent
              a verification link to <strong>{pendingVerification.email}</strong>.
              Once verified, sign in to open your Owner Dashboard.
            </p>
          </div>

          <Link
            href="/auth/login"
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#101D32] px-5 font-heading text-sm font-bold text-white transition-colors hover:bg-[#176B87]"
          >
            <span>Go to Login</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {formError && <AuthAlert tone="error">{formError}</AuthAlert>}
          {successMsg && <AuthAlert tone="success">{successMsg}</AuthAlert>}

          <AuthInput
            id="school-name"
            label="Driving School Name"
            type="text"
            icon={Building2}
            placeholder="e.g., FirstGear Driving School"
            disabled={loading}
            value={schoolName}
            onChange={(e) => {
              setSchoolName(e.target.value);
              clearFieldError("schoolName");
            }}
            error={errors.schoolName}
          />

          <AuthInput
            id="owner-name"
            label="Owner Name"
            type="text"
            icon={User}
            autoComplete="name"
            placeholder="Enter your full name"
            disabled={loading}
            value={ownerName}
            onChange={(e) => {
              setOwnerName(e.target.value);
              clearFieldError("ownerName");
            }}
            error={errors.ownerName}
          />

          <AuthInput
            id="owner-email"
            label="Email Address"
            type="email"
            icon={Mail}
            autoComplete="email"
            placeholder="owner@yourdrivingschool.in"
            disabled={loading}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              clearFieldError("email");
            }}
            error={errors.email}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <AuthInput
              id="owner-phone"
              label="Phone Number"
              type="tel"
              icon={Phone}
              autoComplete="tel"
              placeholder="10-digit mobile"
              disabled={loading}
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                clearFieldError("phone");
              }}
              error={errors.phone}
            />

            <AuthInput
              id="school-city"
              label="City (Optional)"
              type="text"
              icon={MapPin}
              placeholder="e.g., Pune"
              disabled={loading}
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
          </div>

          <AuthInput
            id="school-address"
            label="Business Address"
            type="text"
            icon={MapPin}
            autoComplete="street-address"
            placeholder="Street, area, landmark"
            disabled={loading}
            value={address}
            onChange={(e) => {
              setAddress(e.target.value);
              clearFieldError("address");
            }}
            error={errors.address}
          />

          <PasswordInput
            id="signup-password"
            label="Password"
            autoComplete="new-password"
            placeholder="Min 8 chars, letters & numbers"
            disabled={loading}
            value={password}
            showStrength
            onChange={(e) => {
              setPassword(e.target.value);
              clearFieldError("password");
            }}
            error={errors.password}
          />

          <PasswordInput
            id="signup-confirm"
            label="Confirm Password"
            autoComplete="new-password"
            placeholder="Re-enter your password"
            disabled={loading}
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              clearFieldError("confirmPassword");
            }}
            error={errors.confirmPassword}
          />

          <div>
            <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-slate-600">
              <input
                type="checkbox"
                checked={acceptTerms}
                disabled={loading}
                onChange={(e) => {
                  setAcceptTerms(e.target.checked);
                  clearFieldError("terms");
                }}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-[#176B87]"
              />
              <span>
                I confirm I am an authorized owner of this driving school and
                agree to the DriveSaarthi Terms &amp; Privacy Policy.
              </span>
            </label>
            {errors.terms && (
              <p className="mt-1 text-xs font-medium text-rose-600">{errors.terms}</p>
            )}
          </div>

          <AuthButton
            type="submit"
            loading={loading}
            loadingText={successMsg ? "Redirecting..." : "Creating account..."}
          >
            <span>Create School Account</span>
            <ArrowRight className="h-4 w-4" />
          </AuthButton>
        </form>
      )}
    </AuthShell>
  );
}
