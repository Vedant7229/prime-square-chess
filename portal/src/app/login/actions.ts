"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { STUDENT_CODE_RE, roleFromClaims, safeNext, studentCodeToEmail } from "@/lib/auth-shared";

export type LoginState = { error?: string; mode?: "student" | "admin" } | undefined;

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const mode = formData.get("mode") === "admin" ? "admin" : "student";
  const identifier = String(formData.get("identifier") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!identifier || !password) return { mode, error: "Please fill in both fields." };

  let email: string;
  if (mode === "student") {
    if (!STUDENT_CODE_RE.test(identifier)) {
      return { mode, error: "Student ID should look like PSCA-101." };
    }
    email = studentCodeToEmail(identifier, process.env.STUDENT_EMAIL_DOMAIN || undefined);
  } else {
    email = identifier.toLowerCase();
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error || !data.user) {
    return {
      mode,
      error: mode === "student" ? "Incorrect Student ID or password." : "Incorrect email or password.",
    };
  }

  const role = roleFromClaims(data.user);
  if (mode === "admin" && role !== "admin") {
    await supabase.auth.signOut();
    return { mode, error: "This account does not have admin access." };
  }

  redirect(safeNext(formData.get("next"), role));
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
