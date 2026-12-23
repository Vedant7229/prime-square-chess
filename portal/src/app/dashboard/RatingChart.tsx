"use client";

import { useMemo, useState } from "react";
import { Brush, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PERF_LABEL, daysBefore, type HistoryJson, type Perf } from "@/lib/lichess-shared";

const COLORS: Record<Perf, string> = {
  bullet: "#b8860b",
  blitz: "#1e6fa8",
  rapid: "#3b6751",
  classical: "#8b4f9e",
  puzzle: "#c2410c",
};

const RANGES = ["1M", "3M", "6M", "YTD", "1Y", "ALL"] as const;
type Range = (typeof RANGES)[number];

type Row = { d: string } & Partial<Record<Perf, number>>;

const fmt = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { ...opts, timeZone: "UTC" });
const fmtLong = (iso: string) => fmt(iso, { day: "numeric", month: "short", year: "numeric" });

/** One row per day up to today; each format's rating is carried forward from its first game. */
function buildRows(history: HistoryJson, perfs: Perf[], today: string): Row[] {
  const firsts = perfs.map((p) => history[p]?.[0]?.[0]).filter((d): d is string => !!d);
  if (!firsts.length) return [];
  const cursor: Partial<Record<Perf, { i: number; r?: number }>> = {};
  const rows: Row[] = [];
  const day = new Date(`${firsts.sort()[0]}T00:00:00Z`);
  for (let d = day.toISOString().slice(0, 10); d <= today; day.setUTCDate(day.getUTCDate() + 1), d = day.toISOString().slice(0, 10)) {
    const row: Row = { d };
    for (const p of perfs) {
      const pts = history[p] ?? [];
      const c = (cursor[p] ??= { i: 0 });
      while (c.i < pts.length && pts[c.i][0] <= d) c.r = pts[c.i++][1];
      if (c.r !== undefined) row[p] = c.r;
    }
    rows.push(row);
  }
  return rows;
}

function rangeStart(range: Range, today: string) {
  switch (range) {
    case "1M": return daysBefore(today, 30);
    case "3M": return daysBefore(today, 91);
    case "6M": return daysBefore(today, 182);
    case "YTD": return `${today.slice(0, 4)}-01-01`;
    case "1Y": return daysBefore(today, 365);
    case "ALL": return "";
  }
}

const btn = (active: boolean) =>
  `cursor-pointer px-3 py-1.5 text-xs font-medium transition ${
    active ? "bg-primary text-on-primary" : "bg-surface-white text-on-surface-variant hover:bg-surface-container-low hover:text-primary"
  }`;

export default function RatingChart({
  history,
  perfs: requested,
  today,
}: {
  history: HistoryJson;
  perfs: Perf[];
  today: string;
}) {
  const perfs = useMemo(() => requested.filter((p) => history[p]?.length), [requested, history]);
  const missing = requested.filter((p) => !history[p]?.length);
  const rows = useMemo(() => buildRows(history, perfs, today), [history, perfs, today]);
  const last = Math.max(0, rows.length - 1);

  const indexFor = (r: Range) => {
    const from = rangeStart(r, today);
    const i = rows.findIndex((row) => row.d >= from);
    return i === -1 ? Math.max(0, last - 1) : Math.min(i, Math.max(0, last - 1));
  };

  const [range, setRange] = useState<Range | null>("3M");
  const [win, setWin] = useState(() => ({ start: indexFor("3M"), end: last }));
  const [brushKey, setBrushKey] = useState(0);
  const [hidden, setHidden] = useState<Partial<Record<Perf, boolean>>>({});

  const pick = (r: Range) => {
    setRange(r);
    setWin({ start: indexFor(r), end: last });
    setBrushKey((k) => k + 1); // remount so the Brush picks up the new selection
  };

  const visible = rows.slice(win.start, win.end + 1);
  const stats = perfs.map((p) => {
    const vals = visible.map((r) => r[p]).filter((v): v is number => v !== undefined);
    return { p, current: vals.at(-1), change: vals.length ? vals.at(-1)! - vals[0] : null };
  });
  const span = visible.length ? (Date.parse(visible.at(-1)!.d) - Date.parse(visible[0].d)) / 864e5 : 0;
  const tick = (iso: string) => fmt(iso, span > 400 ? { month: "short", year: "numeric" } : { day: "numeric", month: "short" });

  if (!rows.length) {
    return (
      <p className="py-16 text-center text-sm text-body-muted">
        No rating graph yet — Lichess starts one after a few more rated games.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex overflow-hidden rounded-lg border border-border-warm divide-x divide-border-warm">
          {RANGES.map((r) => (
            <button key={r} type="button" className={btn(r === range)} onClick={() => pick(r)}>
              {r}
            </button>
          ))}
        </div>
        {visible.length > 0 && (
          <span className="text-xs text-body-muted">
            {fmtLong(visible[0].d)} – {fmtLong(visible.at(-1)!.d)}
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {stats.map(({ p, current, change }) => (
          <button
            key={p}
            type="button"
            onClick={() => setHidden((h) => ({ ...h, [p]: !h[p] }))}
            title={hidden[p] ? `Show ${PERF_LABEL[p]}` : `Hide ${PERF_LABEL[p]}`}
            className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition ${
              hidden[p]
                ? "border-dashed border-outline-variant bg-surface-container-low text-body-muted hover:border-outline hover:bg-surface-container"
                : "border-outline-variant bg-surface-white shadow-sm hover:border-outline hover:bg-surface-container-low"
            }`}
            aria-pressed={!hidden[p]}
          >
            <span
              className="h-2.5 w-2.5 rounded-full border-2"
              style={{ borderColor: COLORS[p], background: hidden[p] ? "transparent" : COLORS[p] }}
            />
            <span className={`font-medium ${hidden[p] ? "line-through decoration-outline-variant" : "text-heading-dark"}`}>
              {PERF_LABEL[p]}
            </span>
            {current !== undefined && <span className="tabular-nums text-body-muted">{current}</span>}
            {change !== null && change !== 0 && (
              <span className={`tabular-nums ${change > 0 ? "text-secondary" : "text-error"}`}>
                {change > 0 ? "+" : ""}
                {change}
              </span>
            )}
          </button>
        ))}
      </div>

      {missing.length > 0 && (
        <p className="text-xs text-body-muted">
          No rating graph yet for {missing.map((p) => PERF_LABEL[p]).join(", ")}.
        </p>
      )}

      <div className="h-80 w-full min-w-0">
        <ResponsiveContainer width="100%" height={320}>
          <LineChart key={brushKey} data={rows} margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
            <CartesianGrid stroke="#efeeea" vertical={false} />
            <XAxis dataKey="d" tickFormatter={tick} tick={{ fontSize: 11, fill: "#5f6368" }} minTickGap={40} stroke="#e8e3da" />
            <YAxis
              orientation="right"
              domain={["dataMin - 25", "dataMax + 25"]}
              allowDecimals={false}
              tickFormatter={(v: number) => String(Math.round(v))}
              tick={{ fontSize: 11, fill: "#5f6368" }}
              stroke="#e8e3da"
              width={44}
            />
            <Tooltip
              labelFormatter={(l) => fmtLong(String(l))}
              formatter={(v, name) => [v, PERF_LABEL[name as Perf] ?? name]}
              contentStyle={{ borderRadius: 8, borderColor: "#e8e3da", fontSize: 12 }}
              cursor={{ stroke: "#c1c8c5", strokeDasharray: "3 3" }}
            />
            {perfs.map((p) => (
              <Line
                key={p}
                dataKey={p}
                name={p}
                type="linear"
                stroke={COLORS[p]}
                strokeWidth={2}
                strokeDasharray={p === "puzzle" ? "6 4" : undefined}
                dot={false}
                activeDot={{ r: 4 }}
                hide={!!hidden[p]}
                isAnimationActive={false}
              />
            ))}
            <Brush
              dataKey="d"
              height={44}
              startIndex={win.start}
              endIndex={win.end}
              travellerWidth={10}
              stroke="#3b6751"
              fill="#f5f3ef"
              tickFormatter={(d: string) => fmt(d, { month: "short", year: "2-digit" })}
              onChange={({ startIndex, endIndex }) => {
                if (startIndex === undefined || endIndex === undefined) return;
                setWin({ start: startIndex, end: endIndex });
                setRange(null);
              }}
            >
              <LineChart data={rows}>
                {perfs.map((p) => (
                  <Line key={p} dataKey={p} type="linear" stroke={COLORS[p]} strokeWidth={1} dot={false} hide={!!hidden[p]} isAnimationActive={false} />
                ))}
              </LineChart>
            </Brush>
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
