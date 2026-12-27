import { redirect } from "next/navigation";

export default function LegacyStudentActivationPage() {
  redirect("/student/login");
}
