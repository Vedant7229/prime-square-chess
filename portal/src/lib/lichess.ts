import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  SNAPSHOT_VERSION,
  SYNC_TTL_MS,
  type HistoryJson,
  type Perf,
  type PerfRating,
  type Point,
  type RatingsJson,
  type Snapshot,
} from "@/lib/lichess-shared";

const API = "https://lichess.org/api";
const TZ = process.env.ACADEMY_TIMEZONE || "Asia/Kolkata";
// rating-history names (matched lowercase: Lichess has used "Bullet" and "bullet").
const HISTORY_NAMES: Record<string, Perf> = {
  rapid: "rapid",
  blitz: "blitz",
  bullet: "bullet",
  classical: "classical",
  puzzle: "puzzle",
  puzzles: "puzzle",
};
const SKIP_STATUS = new Set(["created", "started", "aborted", "noStart"]);

export class LichessError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export type SyncResult =
  | { ok: true; snapshot: Snapshot }
  | { ok: false; error: string; rateLimited?: boolean };

/** One request at a time; throws LichessError (429 = rate limited). */
async function lichess(path: string, accept = "application/json") {
  const headers: HeadersInit = { Accept: accept };
  if (process.env.LICHESS_API_TOKEN) headers.Authorization = `Bearer ${process.env.LICHESS_API_TOKEN}`;
  const res = await fetch(`${API}${path}`, { headers, cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (!res.ok) {
    throw new LichessError(
      res.status,
      res.status === 429 ? "Lichess rate limit hit" : res.status === 404 ? "Lichess user not found" : `Lichess HTTP ${res.status}`,
    );
  }
  return res;
}

const localDate = (ms: number) => new Date(ms).toLocaleDateString("en-CA", { timeZone: TZ });

type LichessUser = { id: string; perfs?: Partial<Record<string, { rating: number; games: number; prov?: boolean }>> };
type HistoryEntry = { name: string; points: [number, number, number, number][] };
type Game = {
  status: string;
  createdAt: number;
  winner?: "white" | "black";
  players: Record<"white" | "black", { user?: { id: string } }>;
};

async function fetchLichessData(username: string) {
  const u = encodeURIComponent(username);

  const user = (await (await lichess(`/user/${u}`)).json()) as LichessUser;
  const perfs: Partial<Record<Perf, PerfRating>> = {};
  for (const perf of new Set(Object.values(HISTORY_NAMES))) {
    const p = user.perfs?.[perf];
    if (p?.games) perfs[perf] = { rating: p.rating, games: p.games, prov: !!p.prov };
  }

  const historyRaw = (await (await lichess(`/user/${u}/rating-history`)).json()) as HistoryEntry[];
  const history: HistoryJson = {};
  for (const { name, points } of historyRaw) {
    const perf = HISTORY_NAMES[name.toLowerCase()];
    if (!perf || !points.length) continue;
    const byDay = new Map<string, number>();
    for (const [y, m, d, r] of points) {
      byDay.set(`${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`, r);
    }
    const all = [...byDay].sort(([a], [b]) => (a < b ? -1 : 1)) as Point[];
    history[perf] = all; // full history: the chart offers an ALL range
  }

  const since = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const ndjson = await (
    await lichess(
      `/games/user/${u}?since=${since}&max=500&moves=false&tags=false&perfType=ultraBullet,bullet,blitz,rapid,classical`,
      "application/x-ndjson",
    )
  ).text();

  const id = user.id.toLowerCase();
  let wins = 0, losses = 0, draws = 0;
  const days = new Set<string>();
  for (const line of ndjson.split("\n")) {
    if (!line.trim()) continue;
    const g = JSON.parse(line) as Game;
    if (SKIP_STATUS.has(g.status)) continue;
    const color = g.players.white.user?.id === id ? "white" : g.players.black.user?.id === id ? "black" : null;
    if (!color) continue;
    if (!g.winner) draws++;
    else if (g.winner === color) wins++;
    else losses++;
    days.add(localDate(g.createdAt));
  }

  return {
    ratings_json: { v: SNAPSHOT_VERSION, username: id, perfs } satisfies RatingsJson,
    rating_history_json: history,
    games_last_30_days: wins + losses + draws,
    wins,
    losses,
    draws,
    active_days_last_30: Math.min(30, days.size),
  };
}

/**
 * Fetch from Lichess and upsert the snapshot with the service role (RLS bypass).
 * Callers must authorize first. Never touches students.photo_url.
 */
export async function syncLichessSnapshot(studentId: string, username: string): Promise<SyncResult> {
  const admin = createAdminClient();
  let row: Omit<Snapshot, "student_id" | "last_synced_at">;
  try {
    row = await fetchLichessData(username.trim());
  } catch (e) {
    if (e instanceof LichessError && e.status === 429) return { ok: false, error: e.message, rateLimited: true };
    if (!(e instanceof LichessError && e.status === 404)) {
      return { ok: false, error: e instanceof Error ? e.message : "Lichess sync failed" };
    }
    // Unknown account: cache the miss so dashboards don't refetch on every load.
    row = {
      ratings_json: { v: SNAPSHOT_VERSION, username: username.trim().toLowerCase(), notFound: true },
      rating_history_json: {},
      games_last_30_days: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      active_days_last_30: 0,
    };
  }

  // Never let an empty rating-history response wipe history we already have.
  if (!Object.keys(row.rating_history_json).length && !row.ratings_json.notFound) {
    const { data: prev } = await admin
      .from("lichess_snapshots")
      .select("ratings_json, rating_history_json")
      .eq("student_id", studentId)
      .maybeSingle<Pick<Snapshot, "ratings_json" | "rating_history_json">>();
    const kept = prev?.ratings_json?.username === row.ratings_json.username ? prev?.rating_history_json : null;
    if (kept && Object.keys(kept).length) row.rating_history_json = kept;
  }

  const { data, error } = await admin
    .from("lichess_snapshots")
    .upsert({ student_id: studentId, ...row, last_synced_at: new Date().toISOString() })
    .select()
    .single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, snapshot: data as Snapshot };
}

/** Snapshot is stale if missing, older than 15 min, or taken for another username. */
export function isStale(snapshot: Snapshot | null, username: string) {
  if (!snapshot?.last_synced_at) return true;
  if (snapshot.ratings_json?.v !== SNAPSHOT_VERSION) return true; // older format: resync
  if (snapshot.ratings_json?.username !== username.trim().toLowerCase()) return true;
  return Date.now() - new Date(snapshot.last_synced_at).getTime() >= SYNC_TTL_MS;
}
