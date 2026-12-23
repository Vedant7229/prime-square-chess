import { Suspense } from "react";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PHOTO_BUCKET, nextStudentCode, type Student, type StudentRow } from "@/lib/students";
import StudentDirectory from "./StudentDirectory";

export const metadata: Metadata = { title: "Students | Admin" };

export default function AdminPage() {
  return (
    <Suspense fallback={<p className="text-body-muted">Loading students…</p>}>
      <Directory />
    </Suspense>
  );
}

async function Directory() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from("students").select("*").order("student_code");
  if (error) throw new Error(error.message);

  const students = (data ?? []) as Student[];
  const paths = students.map((s) => s.photo_url).filter((p): p is string => !!p);
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data: urls } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(paths, 60 * 60);
    urls?.forEach((u) => u.path && u.signedUrl && signed.set(u.path, u.signedUrl));
  }

  const rows: StudentRow[] = students.map((s) => ({
    ...s,
    photo_signed_url: s.photo_url ? (signed.get(s.photo_url) ?? null) : null,
  }));

  return (
    <StudentDirectory
      students={rows}
      suggestedCode={nextStudentCode(students.map((s) => s.student_code))}
      portalUrl={process.env.PORTAL_URL ?? "https://portal.primesquarechess.com"}
    />
  );
}
