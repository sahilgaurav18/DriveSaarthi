"use client";
import { StudentsModule } from "@/components/owner/modules/StudentsModule";
import { AdmissionPendingNotice } from "@/components/shared/AdmissionPendingNotice";
export default function OwnerStudentsPage() {
  return (
    <>
      <AdmissionPendingNotice href="/owner/admissions" />
      <StudentsModule />
    </>
  );
}

