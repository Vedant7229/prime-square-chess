import { Suspense } from "react";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { DATE_RE, type AttendanceStatus, type Level } from "@/lib/students";
import RollCall from "./RollCall";

export const metadata: Metadata = { title: "Attendance | Admin" };

export default function AttendancePage({ searchParams }: PageProps<"/admin/attendance">) {
  return (
    <Suspense fallback={<p className="text-body-muted">Loading roll call…</p>}>
      <Roster searchParams={searchParams} />
    </Suspense>
  );
}

async function Roster({ searchParams }: Pick<PageProps<"/admin/attendance">, "searchParams">) {
  await requireAdmin();
  const { date, level } = await searchParams;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: process.env.ACADEMY_TIMEZONE || "Asia/Kolkata" });
  const classDate = typeof date === "string" && DATE_RE.test(date) ? date : today;

  const supabase = await createClient();
  const [students, records] = await Promise.all([
    supabase.from("students").select("id, student_code, full_name, level").order("full_name"),
    supabase.from("attendance").select("student_id, status").eq("class_date", classDate),
  ]);
  if (students.error) throw new Error(students.error.message);
  if (records.error) throw new Error(records.error.message);

  const initial: Record<string, AttendanceStatus> = {};
  records.data.forEach((r) => (initial[r.student_id] = r.status as AttendanceStatus));

  return (
    <RollCall
      key={classDate}
      classDate={classDate}
      today={today}
      initialLevel={typeof level === "string" ? level : "all"}
      students={students.data as { id: string; student_code: string; full_name: string; level: Level }[]}
      initial={initial}
    />
  );
}
