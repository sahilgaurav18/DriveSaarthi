"use client";

import React, { useState } from "react";
import { CheckCircle2, ExternalLink, FileText, Upload } from "lucide-react";
import { fileService } from "@/services/file.service";
import { useStudentData } from "@/components/student/StudentDataProvider";
import {
  StudentCard,
  StudentLoadingSkeleton,
  StudentPageHeader,
} from "@/components/student/StudentUi";

export default function StudentDocumentsPage() {
  const { overview, loading, refresh } = useStudentData();
  const [busyCategory, setBusyCategory] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const upload = async (category: "id_proofs" | "student_photos", file?: File) => {
    if (!file) return;
    setBusyCategory(category);
    setMessage(null);
    try {
      await fileService.upload(file, category, true);
      setMessage({ type: "success", text: "Document uploaded securely to private storage." });
      await refresh();
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Upload failed.",
      });
    } finally {
      setBusyCategory(null);
    }
  };

  const viewSigned = async (path: string) => {
    setMessage(null);
    try {
      const res = await fileService.getSignedUrl(path);
      if (res.signed_url) {
        window.open(res.signed_url, "_blank", "noopener,noreferrer");
      }
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Could not generate secure preview link.",
      });
    }
  };

  if (loading && !overview) return <StudentLoadingSkeleton />;

  const docs = [
    {
      label: "Identity Proof (Aadhaar / PAN / Passport)",
      category: "id_proofs" as const,
      path: overview?.student.id_proof_document_path ?? null,
    },
    {
      label: "Student Profile Photo",
      category: "student_photos" as const,
      path: overview?.student.photo_path ?? null,
    },
  ];

  return (
    <div className="space-y-6">
      <StudentPageHeader
        eyebrow="Private Storage"
        title="My Documents"
        description="Securely upload and preview your identity proof and profile photograph. All files are encrypted and stored privately."
      />

      {message ? (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
            message.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{message.text}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {docs.map((item) => (
          <StudentCard key={item.category} className="space-y-4 p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB]">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#101D32]">{item.label}</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {item.path ? "Uploaded & stored securely" : "Not uploaded yet"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              {item.path ? (
                <button
                  type="button"
                  onClick={() => void viewSigned(item.path as string)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#101D32] hover:bg-slate-50"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Preview File
                </button>
              ) : null}
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#101D32] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#163B5E]">
                <Upload className="h-3.5 w-3.5" />
                {busyCategory === item.category ? "Uploading…" : item.path ? "Replace" : "Upload"}
                <input
                  type="file"
                  className="sr-only"
                  disabled={busyCategory === item.category}
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={(e) => void upload(item.category, e.target.files?.[0])}
                />
              </label>
            </div>
            <p className="text-[11px] text-slate-400">Accepted: JPG, PNG, WebP, or PDF (max 10 MB).</p>
          </StudentCard>
        ))}
      </div>
    </div>
  );
}
