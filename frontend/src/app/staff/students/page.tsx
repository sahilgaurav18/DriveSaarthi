"use client";
import { StudentsModule } from "@/components/owner/modules/StudentsModule";
import { AdmissionPendingNotice } from "@/components/shared/AdmissionPendingNotice";
export default function StaffStudentsPage() {
  return (
    <>
      <AdmissionPendingNotice href="/staff/admissions" />
      <StudentsModule />
    </>
  );
}

