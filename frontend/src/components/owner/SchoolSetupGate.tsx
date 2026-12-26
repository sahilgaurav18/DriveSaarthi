"use client";

import React, { useRef, useState } from "react";
import { AlertCircle, Building2, Loader2, LogOut, MapPin, Phone, ShieldAlert } from "lucide-react";
import { setActiveSchoolId } from "@/lib/api-client";
import { fetchCurrentUser, logoutUser } from "@/services/auth.service";
import { schoolService } from "@/services/school.service";
import { AuthUser } from "@/types/auth";

interface SchoolSetupGateProps {
  user: AuthUser;
  onComplete: (updatedUser: AuthUser) => void;
  onSignedOut: () => void;
}

const inputCls =
  "mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

export function SchoolSetupGate({ user, onComplete, onSignedOut }: SchoolSetupGateProps) {
  const submittingRef = useRef(false);

  const [schoolName, setSchoolName] = useState("");
  const [phone, setPhone] = useState(user.phone || "");
  const [city, setCity] = useState(user.city || "");
  const [address, setAddress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (submittingRef.current) return;
    setError(null);

    const trimmedName = schoolName.trim();
    const trimmedPhone = phone.trim();
    const trimmedCity = city.trim();
    const trimmedAddress = address.trim();

    if (trimmedName.length < 2) {
      setError("Enter your driving school name (at least 2 characters).");
      return;
    }
    const digits = trimmedPhone.replace(/\D/g, "");
    if (digits.length < 7 || digits.length > 15) {
      setError("Enter a valid business phone number (7–15 digits).");
      return;
    }
    if (trimmedAddress.length < 5) {
      setError("Enter your driving school's business address.");
      return;
    }

    submittingRef.current = true;
    setSaving(true);
    try {
      const created = await schoolService.register({
        name: trimmedName,
        email: user.email,
        phone: trimmedPhone,
        address: trimmedAddress,
        city: trimmedCity || undefined,
        country: "India",
      });
      setActiveSchoolId(created.id);
      const refreshed = await fetchCurrentUser();
      if (!refreshed) {
        setError("Your school was created, but we could not refresh your session. Please sign in again.");
        return;
      }
      onComplete(refreshed);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not register your driving school right now. Please try again."
      );
    } finally {
      submittingRef.current = false;
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    await logoutUser();
    onSignedOut();
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 py-10 text-[#101D32]">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-200">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900">
              Complete Driving School Setup
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Signed in as <span className="font-semibold text-slate-900">{user.email}</span>, but no active driving school membership is linked to this account yet.
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-600">
          Register your driving school below to create your workspace and become its owner. If you were invited to an existing school as staff, instructor, or student, sign out and ask the school owner to verify your membership.
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label htmlFor="setup-school-name" className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Building2 className="h-3.5 w-3.5 text-slate-400" />
              Driving School Name *
            </label>
            <input
              id="setup-school-name"
              type="text"
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              placeholder="e.g., FirstGear Driving School"
              className={inputCls}
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="setup-phone" className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Phone className="h-3.5 w-3.5 text-slate-400" />
                Business Phone *
              </label>
              <input
                id="setup-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g., 9822001234"
                className={inputCls}
                required
              />
            </div>

            <div>
              <label htmlFor="setup-city" className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                City
              </label>
              <input
                id="setup-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g., Pune"
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label htmlFor="setup-address" className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <MapPin className="h-3.5 w-3.5 text-slate-400" />
              Business Address *
            </label>
            <input
              id="setup-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Street, area, landmark"
              className={inputCls}
              required
            />
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={() => void handleSignOut()}
              disabled={saving || signingOut}
              className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              {signingOut ? "Signing out..." : "Sign out"}
            </button>

            <button
              type="submit"
              disabled={saving || signingOut}
              className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {saving ? "Creating School..." : "Create Driving School"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

