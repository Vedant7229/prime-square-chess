// Lichess snapshot types + pure helpers (safe for server and client).

export const PERFS = ["rapid", "blitz", "bullet", "classical", "puzzle"] as const;
export type Perf = (typeof PERFS)[number];

export const PERF_LABEL: Record<Perf, string> = {
  rapid: "Rapid",
  blitz: "Blitz",
  bullet: "Bullet",
  classical: "Classical",
  puzzle: "Puzzles",
};

export const SYNC_TTL_MS = 15 * 60 * 1000;
/** Bump when the snapshot shape changes so cached rows re-sync. */
export const SNAPSHOT_VERSION = 5;

export type PerfRating = { rating: number; games: number; prov: boolean };

/** lichess_snapshots.ratings_json */
export type RatingsJson = {
  v?: number;
  username?: string; // lowercased Lichess id the snapshot was taken for
  notFound?: boolean;
  perfs?: Partial<Record<Perf, PerfRating>>;
};

/** [YYYY-MM-DD, rating], ascending by date. */
export type Point = [string, number];
/** lichess_snapshots.rating_history_json */
export type HistoryJson = Partial<Record<Perf, Point[]>>;

export type Snapshot = {
  student_id: string;
  ratings_json: RatingsJson;
  rating_history_json: HistoryJson;
  games_last_30_days: number;
  wins: number;
  losses: number;
  draws: number;
  active_days_last_30: number;
  last_synced_at: string | null;
};

/** YYYY-MM-DD `days` before `isoDate`. */
export function daysBefore(isoDate: string, days: number) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

/**
 * Points from `from` to `today`: carries the last earlier rating in as a
 * baseline at `from` and extends the latest rating out to `today`.
 */
export function windowPoints(points: Point[] | undefined, from: string, today: string): Point[] {
  if (!points?.length) return [];
  const i = points.findIndex(([d]) => d >= from);
  const before = i === -1 ? points.at(-1) : i > 0 ? points[i - 1] : undefined;
  const out: Point[] = before ? [[from, before[1]]] : [];
  if (i !== -1) out.push(...points.slice(i));
  const last = out.at(-1);
  if (last && last[0] < today) out.push([today, last[1]]);
  return out;
}

export function delta(points: Point[]) {
  return points.length ? points.at(-1)![1] - points[0][1] : 0;
}
