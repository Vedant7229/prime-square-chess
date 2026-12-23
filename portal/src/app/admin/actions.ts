"use server";

import { refresh } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { STUDENT_CODE_RE, studentCodeToEmail } from "@/lib/auth-shared";
import {
  ATTENDANCE_STATUSES,
  DATE_RE,
  LEVELS,
  MIN_PASSWORD,
  PHOTO_BUCKET,
  PHOTO_TYPES,
  type AttendanceStatus,
  type Level,
} from "@/lib/students";

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const fail = (error: string) => ({ ok: false as const, error });
const emailFor = (code: string) => studentCodeToEmail(code, process.env.STUDENT_EMAIL_DOMAIN || undefined);
const text = (fd: FormData, k: string) => {
  const v = String(fd.get(k) ?? "").trim();
  return v === "" ? null : v;
};

function profileFields(fd: FormData) {
  const full_name = text(fd, "full_name");
  if (!full_name) return fail("Full name is required.");

  const ageRaw = text(fd, "age");
  const age = ageRaw === null ? null : Number(ageRaw);
  if (age !== null && (!Number.isInteger(age) || age < 3 || age > 99)) return fail("Age must be 3–99.");

  const level = (text(fd, "level") ?? "Beginner") as Level;
  if (!LEVELS.includes(level)) return fail("Invalid level.");

  const date_joined = text(fd, "date_joined");
  if (date_joined && !DATE_RE.test(date_joined)) return fail("Invalid join date.");

  return {
    ok: true as const,
    fields: {
      full_name,
      age,
      level,
      ...(date_joined ? { date_joined } : {}),
      parent_name: text(fd, "parent_name"),
      address: text(fd, "address"),
      city: text(fd, "city"),
      state: text(fd, "state"),
      country: text(fd, "country"),
      lichess_username: text(fd, "lichess_username"),
      fide_id: text(fd, "fide_id"),
      coach_note: text(fd, "coach_note"),
      homework: text(fd, "homework"),
    },
  };
}

/** Create (with Auth login) or update a student. Student ID is immutable after creation. */
export async function saveStudent(fd: FormData): Promise<Result<{ id: string; code: string }>> {
  await requireAdmin();
  const parsed = profileFields(fd);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const id = text(fd, "id");

  if (id) {
    const { data, error } = await supabase
      .from("students")
      .update(parsed.fields)
      .eq("id", id)
      .select("id, student_code")
      .single();
    if (error) return fail(error.message);
    refresh();
    return { ok: true, id: data.id, code: data.student_code };
  }

  const code = (text(fd, "student_code") ?? "").toUpperCase();
  const password = String(fd.get("password") ?? "");
  if (!STUDENT_CODE_RE.test(code)) return fail("Student ID should look like PSCA-101.");
  if (password.length < MIN_PASSWORD) return fail(`Password must be at least ${MIN_PASSWORD} characters.`);

  const { count } = await supabase
    .from("students")
    .select("id", { count: "exact", head: true })
    .eq("student_code", code);
  if (count) return fail(`${code} already exists.`);

  const admin = createAdminClient();
  const { data: auth, error: authErr } = await admin.auth.admin.createUser({
    email: emailFor(code),
    password,
    email_confirm: true,
    app_metadata: { role: "student" },
    user_metadata: { student_code: code },
  });
  if (authErr || !auth.user) return fail(authErr?.message ?? "Could not create login.");

  const { data, error } = await supabase
    .from("students")
    .insert({ ...parsed.fields, student_code: code, auth_user_id: auth.user.id })
    .select("id")
    .single();
  if (error) {
    await admin.auth.admin.deleteUser(auth.user.id); // roll back orphan login
    return fail(error.message);
  }

  refresh();
  return { ok: true, id: data.id, code };
}

/** Set or reset a student's password (creates the Auth user if missing). */
export async function setStudentPassword(
  studentId: string,
  password: string,
): Promise<Result<{ code: string }>> {
  await requireAdmin();
  if (password.length < MIN_PASSWORD) return fail(`Password must be at least ${MIN_PASSWORD} characters.`);

  const supabase = await createClient();
  const { data: s, error } = await supabase
    .from("students")
    .select("student_code, auth_user_id")
    .eq("id", studentId)
    .single();
  if (error || !s) return fail("Student not found.");

  const admin = createAdminClient();
  if (s.auth_user_id) {
    const { error: e } = await admin.auth.admin.updateUserById(s.auth_user_id, { password });
    if (e) return fail(e.message);
  } else {
    const { data: auth, error: e } = await admin.auth.admin.createUser({
      email: emailFor(s.student_code),
      password,
      email_confirm: true,
      app_metadata: { role: "student" },
      user_metadata: { student_code: s.student_code },
    });
    if (e || !auth.user) return fail(e?.message ?? "Could not create login.");
    const { error: linkErr } = await supabase
      .from("students")
      .update({ auth_user_id: auth.user.id })
      .eq("id", studentId);
    if (linkErr) {
      await admin.auth.admin.deleteUser(auth.user.id);
      return fail(linkErr.message);
    }
    refresh();
  }
  return { ok: true, code: s.student_code };
}

/** Signed upload URL so the browser uploads straight to the private bucket. */
export async function createPhotoUpload(
  studentId: string,
  contentType: string,
): Promise<Result<{ path: string; token: string }>> {
  await requireAdmin();
  if (!(PHOTO_TYPES as readonly string[]).includes(contentType)) return fail("Use a JPG, PNG or WebP image.");

  const ext = contentType.split("/")[1].replace("jpeg", "jpg");
  const path = `${studentId}/${Date.now()}.${ext}`;
  const { data, error } = await createAdminClient().storage.from(PHOTO_BUCKET).createSignedUploadUrl(path);
  if (error) return fail(error.message);
  return { ok: true, path: data.path, token: data.token };
}

/** Point the student at an uploaded photo and delete the previous one. */
export async function setStudentPhoto(studentId: string, path: string): Promise<Result> {
  await requireAdmin();
  if (!path.startsWith(`${studentId}/`)) return fail("Invalid photo path.");

  const supabase = await createClient();
  const { data: prev } = await supabase.from("students").select("photo_url").eq("id", studentId).single();
  const { error } = await supabase.from("students").update({ photo_url: path }).eq("id", studentId);
  if (error) return fail(error.message);

  if (prev?.photo_url && prev.photo_url !== path) {
    await createAdminClient().storage.from(PHOTO_BUCKET).remove([prev.photo_url]);
  }
  refresh();
  return { ok: true };
}

/** Batch upsert roll-call for one class date. */
export async function saveAttendance(
  classDate: string,
  entries: { student_id: string; status: AttendanceStatus }[],
): Promise<Result<{ saved: number }>> {
  await requireAdmin();
  if (!DATE_RE.test(classDate)) return fail("Invalid date.");
  const rows = entries
    .filter((e) => typeof e.student_id === "string" && ATTENDANCE_STATUSES.includes(e.status))
    .map((e) => ({ student_id: e.student_id, status: e.status, class_date: classDate }));
  if (!rows.length) return fail("Nothing to save.");

  const supabase = await createClient();
  const { error } = await supabase.from("attendance").upsert(rows, { onConflict: "student_id,class_date" });
  if (error) return fail(error.message);
  refresh();
  return { ok: true, saved: rows.length };
}

/** Permanently delete a student, their cascaded data, Auth login, and stored photos. */
export async function deleteStudent(studentId: string): Promise<Result<{ code: string }>> {
  await requireAdmin();
  if (!studentId) return fail("Invalid student ID.");

  const supabase = await createClient();
  const { data: s, error: fetchErr } = await supabase
    .from("students")
    .select("id, student_code, auth_user_id, photo_url")
    .eq("id", studentId)
    .single();
  if (fetchErr || !s) return fail("Student not found.");

  const { error: deleteErr } = await supabase.from("students").delete().eq("id", studentId);
  if (deleteErr) return fail(deleteErr.message);

  const admin = createAdminClient();

  const { data: files } = await admin.storage.from(PHOTO_BUCKET).list(studentId);
  const paths = new Set<string>((files ?? []).map((f) => `${studentId}/${f.name}`));
  if (s.photo_url) paths.add(s.photo_url);
  if (paths.size) {
    await admin.storage.from(PHOTO_BUCKET).remove([...paths]);
  }

  let authError: string | undefined;
  if (s.auth_user_id) {
    const { error } = await admin.auth.admin.deleteUser(s.auth_user_id);
    if (error && error.status !== 404) {
      authError = error.message;
    }
  }

  refresh();
  if (authError) {
    return fail(`Deleted ${s.student_code}, but could not remove login: ${authError}`);
  }
  return { ok: true, code: s.student_code };
}
