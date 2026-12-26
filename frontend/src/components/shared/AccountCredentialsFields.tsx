"use client";

import React, { useState } from "react";
import { Check, Copy, Eye, EyeOff, KeyRound, RefreshCw, ShieldCheck } from "lucide-react";
import { LoginAccountStatus } from "@/types/owner";
import { AccountStatusBadge } from "./AccountStatusBadge";

const inputCls =
  "mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-[#176B87] focus:ring-2 focus:ring-[#176B87]/15";

export function generateSecureTempPassword(length = 12): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
    const arr = new Uint32Array(length);
    window.crypto.getRandomValues(arr);
    return Array.from(arr, (n) => chars[n % chars.length]).join("");
  }
  return Array.from({ length }, (_, i) => chars[(i * 7 + 13) % chars.length]).join("");
}

interface AccountCredentialsFieldsProps {
  roleLabel: "Staff" | "Instructor";
  createLogin: boolean;
  onToggleCreateLogin: (val: boolean) => void;
  loginIdentifier: string;
  onChangeLoginIdentifier: (val: string) => void;
  tempPassword: string;
  onChangeTempPassword: (val: string) => void;
  confirmPassword: string;
  onChangeConfirmPassword: (val: string) => void;
}

export function AccountCredentialsFields({
  roleLabel,
  createLogin,
  onToggleCreateLogin,
  loginIdentifier,
  onChangeLoginIdentifier,
  tempPassword,
  onChangeTempPassword,
  confirmPassword,
  onChangeConfirmPassword,
}: AccountCredentialsFieldsProps) {
  const [showPw, setShowPw] = useState(false);

  const handleGenerate = () => {
    const pw = generateSecureTempPassword(12);
    onChangeTempPassword(pw);
    onChangeConfirmPassword(pw);
    setShowPw(true);
  };

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-[#F5F7FA]/80 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#176B87]" />
          <span className="text-xs font-bold text-[#101D32]">Login Account Access</span>
        </div>
        <span className="rounded-full bg-[#101D32] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
          Role: {roleLabel} (Fixed)
        </span>
      </div>

      <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
        <input
          type="checkbox"
          checked={createLogin}
          onChange={(e) => onToggleCreateLogin(e.target.checked)}
          className="h-4 w-4 rounded border-slate-300 accent-[#176B87]"
        />
        Create login credentials for this {roleLabel.toLowerCase()} member
      </label>

      {createLogin ? (
        <div className="space-y-3 border-t border-slate-200/80 pt-3">
          <div>
            <label className="text-xs font-semibold text-slate-700">
              Username or Email for Login *
            </label>
            <input
              className={inputCls}
              value={loginIdentifier}
              onChange={(e) => onChangeLoginIdentifier(e.target.value)}
              placeholder={`${roleLabel.toLowerCase()}@firstgear.in`}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">
                  Temporary Password *
                </label>
                <button
                  type="button"
                  onClick={handleGenerate}
                  className="inline-flex cursor-pointer items-center gap-1 text-[10px] font-bold text-[#176B87] hover:underline"
                >
                  <RefreshCw className="h-3 w-3" /> Generate
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPw ? "text" : "password"}
                  className={`${inputCls} pr-9`}
                  value={tempPassword}
                  onChange={(e) => onChangeTempPassword(e.target.value)}
                  placeholder="Min 8 characters"
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((p) => !p)}
                  aria-label={showPw ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-3.5 cursor-pointer text-slate-400 hover:text-slate-700"
                >
                  {showPw ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">
                Confirm Password *
              </label>
              <input
                type={showPw ? "text" : "password"}
                className={inputCls}
                value={confirmPassword}
                onChange={(e) => onChangeConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                autoComplete="new-password"
              />
            </div>
          </div>

          <p className="flex items-start gap-1.5 text-[11px] text-slate-500">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#176B87]" />
            <span>
              Frontend preview: passwords are never saved to browser storage.
              Backend account-creation API integration is required to provision
              real credentials.
            </span>
          </p>
        </div>
      ) : (
        <p className="text-[11px] text-slate-500">
          Profile will be saved with status <strong>Not Created</strong>. You can
          enable login access later.
        </p>
      )}
    </div>
  );
}

export function AccountCreatedConfirmation({
  name,
  roleLabel,
  loginIdentifier,
  accountStatus,
  tempPassword,
  onDone,
}: {
  name: string;
  roleLabel: "Staff" | "Instructor";
  loginIdentifier?: string;
  accountStatus: LoginAccountStatus;
  tempPassword?: string;
  onDone: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!tempPassword) return;
    try {
      await navigator.clipboard.writeText(tempPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-[#176B87]/25 bg-[#176B87]/5 p-4 text-center">
        <Check className="mx-auto h-8 w-8 text-[#176B87]" />
        <h3 className="mt-2 text-sm font-bold text-[#101D32]">
          {roleLabel} Profile Saved
        </h3>
        <p className="mt-1 text-slate-600">
          Use the common Login page (<code>/auth/login</code>) once backend
          provisioning is connected.
        </p>
      </div>

      <dl className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex justify-between gap-2">
          <dt className="text-slate-500">Name</dt>
          <dd className="font-semibold text-[#101D32]">{name}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-slate-500">Role</dt>
          <dd className="font-semibold text-[#101D32]">{roleLabel}</dd>
        </div>
        {loginIdentifier && (
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">Login Email / Username</dt>
            <dd className="font-mono font-semibold text-[#101D32]">{loginIdentifier}</dd>
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <dt className="text-slate-500">Account Status</dt>
          <dd><AccountStatusBadge status={accountStatus} /></dd>
        </div>
      </dl>

      {tempPassword && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
          <p className="text-[11px] font-bold text-amber-900">
            Temporary Password (shown once in memory — not stored)
          </p>
          <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-white px-3 py-2">
            <code className="font-mono text-xs font-bold text-[#101D32]">
              {tempPassword}
            </code>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex cursor-pointer items-center gap-1 rounded bg-[#101D32] px-2 py-1 text-[10px] font-semibold text-white hover:bg-[#176B87]"
            >
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <p className="mt-1.5 text-[10px] text-amber-800">
            Discard after closing. Never persisted in localStorage or displayed again.
          </p>
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onDone}
          className="h-9 cursor-pointer rounded-lg bg-[#101D32] px-5 text-xs font-semibold text-white hover:bg-[#176B87]"
        >
          Done
        </button>
      </div>
    </div>
  );
}

