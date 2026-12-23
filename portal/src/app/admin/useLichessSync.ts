"use client";

import { useRef, useState } from "react";
import { syncStudentLichess } from "@/app/actions/lichess";

const GAP_MS = 1_000;
const BACKOFF_MS = 60_000;
const MAX_RETRIES = 2;

type Target = { id: string; full_name: string };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Sequential Lichess sync: one student at a time, 1s apart, 60s pause on 429. */
export function useLichessSync() {
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [status, setStatus] = useState<Record<string, { ok: boolean; text: string }>>({});
  const [bulk, setBulk] = useState<string | null>(null);
  const cancelled = useRef(false);

  async function syncOne(s: Target) {
    setBusy((b) => ({ ...b, [s.id]: true }));
    try {
      const res = await syncStudentLichess(s.id);
      setStatus((m) => ({
        ...m,
        [s.id]: res.ok ? { ok: true, text: `Synced · ${res.games} games/30d` } : { ok: false, text: res.error },
      }));
      return res;
    } catch {
      const res = { ok: false as const, error: "Sync failed." };
      setStatus((m) => ({ ...m, [s.id]: { ok: false, text: res.error } }));
      return res;
    } finally {
      setBusy((b) => ({ ...b, [s.id]: false }));
    }
  }

  async function syncAll(targets: Target[]) {
    cancelled.current = false;
    let done = 0;
    for (const [i, s] of targets.entries()) {
      for (let attempt = 0; ; attempt++) {
        if (cancelled.current) return setBulk(null);
        setBulk(`Syncing ${i + 1}/${targets.length}: ${s.full_name}`);
        const res = await syncOne(s);
        if (res.ok || !("rateLimited" in res && res.rateLimited) || attempt >= MAX_RETRIES) break;
        for (let left = BACKOFF_MS / 1000; left > 0 && !cancelled.current; left--) {
          setBulk(`Lichess rate limit — resuming in ${left}s…`);
          await sleep(1000);
        }
      }
      done++;
      if (i < targets.length - 1) await sleep(GAP_MS);
    }
    setBulk(`Done · ${done} processed`);
    setTimeout(() => setBulk(null), 4000);
  }

  return {
    busy,
    status,
    bulk,
    bulkRunning: !!bulk && !bulk.startsWith("Done"),
    syncOne,
    syncAll,
    cancel: () => (cancelled.current = true),
  };
}
