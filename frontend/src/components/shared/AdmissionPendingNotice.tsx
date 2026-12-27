import Link from "next/link";

export function AdmissionPendingNotice({ href }: { href: string }) {
  return (
    <div
      role="status"
      className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-950"
    >
      <p>
        New student records remain pending until admission is confirmed. Student portal
        services stay locked until approval.
      </p>
      <Link
        href={href}
        className="shrink-0 font-semibold underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-600"
      >
        Manage admissions
      </Link>
    </div>
  );
}
