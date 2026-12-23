"use server";

import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { syncLichessSnapshot } from "@/lib/lichess";

export type SyncActionResult =
  | { ok: true; games: number }
  | { ok: false; error: string; rateLimited?: boolean };

/** Admin-only forced sync of one student (ignores the 15-min cooldown). */
export async function syncStudentLichess(studentId: string): Promise<SyncActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { data: s, error } = await supabase
    .from("students")
    .select("id, lichess_username")
    .eq("id", studentId)
    .single();
  if (error || !s) return { ok: false, error: "Student not found." };
  if (!s.lichess_username) return { ok: false, error: "No Lichess username." };

  const res = await syncLichessSnapshot(s.id, s.lichess_username);
  if (!res.ok) return res;
  if (res.snapshot.ratings_json.notFound) return { ok: false, error: "Lichess user not found." };
  return { ok: true, games: res.snapshot.games_last_30_days };
}
