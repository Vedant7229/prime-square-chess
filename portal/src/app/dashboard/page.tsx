import { Suspense, type ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import {
  BookOpen,
  Cake,
  CalendarDays,
  ChartLine as LineChartIcon,
  ExternalLink,
  IdCard,
  MapPin,
  MessageSquareQuote,
  TrendingUp,
  UserRound,
  Users,
} from "lucide-react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isStale, syncLichessSnapshot } from "@/lib/lichess";
import { PERFS, PERF_LABEL, daysBefore, delta, windowPoints, type Snapshot } from "@/lib/lichess-shared";
import { LEVEL_BADGE, PHOTO_BUCKET, type AttendanceStatus, type Student } from "@/lib/students";
import Logo from "@/components/Logo";
import LogoutButton from "@/components/LogoutButton";
import RatingChart from "./RatingChart";

export const metadata: Metadata = { title: "Dashboard | Prime Square Chess Academy" };

const TZ = process.env.ACADEMY_TIMEZONE || "Asia/Kolkata";
const card = "editorial-shadow ghost-border rounded-2xl bg-surface-white p-5 md:p-6";

export default function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  return (
    <div className="flex flex-1 flex-col bg-surface-container">
      <header className="sticky top-0 z-30 border-b border-border-warm bg-surface-white/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-container-max items-center justify-between gap-3 px-margin-mobile py-3 md:px-margin-desktop">
          <Link href="/dashboard" className="flex min-w-0 items-center gap-4">
            <Logo className="h-9 shrink-0 sm:h-11 md:h-14" priority />
            <span className="hidden h-10 w-px bg-border-warm md:block" />
            <span className="hidden leading-tight md:block">
              <span className="block font-display text-lg font-semibold text-primary">Prime Square Chess Academy</span>
              <span className="block text-[11px] font-medium uppercase tracking-[0.18em] text-body-muted">Student Portal</span>
            </span>
          </Link>
          <Suspense fallback={null}>
            <UserMenu />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto w-full max-w-container-max flex-1 px-margin-mobile py-6 md:px-margin-desktop md:py-8">
        <Suspense fallback={<p className="text-body-muted">Loading dashboard…</p>}>
          <Dashboard searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function UserMenu() {
  const user = await requireUser();
  return (
    <div className="flex shrink-0 items-center gap-2 text-sm">
      {user.role === "admin" && (
        <Link href="/admin" className="rounded-md px-3 py-2 font-medium text-primary hover:bg-surface-container-low">
          Admin
        </Link>
      )}
      <LogoutButton className="btn-secondary !px-3 !py-2 text-sm sm:!px-4" />
    </div>
  );
}

// --- helpers (outside components: they read the clock) ---------------------
const todayLocal = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ });
function minutesAgo(iso: string) {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  return m < 1 ? "just now" : m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
}
const fmtDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

async function Dashboard({ searchParams }: Pick<PageProps<"/dashboard">, "searchParams">) {
  await connection();
  const user = await requireUser();
  const supabase = await createClient();
  const isAdmin = user.role === "admin";
  const sp = await searchParams;
  const code = typeof sp.student === "string" ? sp.student.trim().toUpperCase() : "";

  let picker: ReactNode = null;
  if (isAdmin) {
    const { data } = await supabase.from("students").select("student_code, full_name").order("student_code");
    picker = <StudentPicker students={data ?? []} current={code} />;
    if (!code) return <div className="space-y-5">{picker}<Empty>Pick a student to preview their dashboard.</Empty></div>;
  }

  const base = supabase.from("students").select("*");
  const { data: student } = await (isAdmin ? base.eq("student_code", code) : base.eq("auth_user_id", user.id)).maybeSingle<Student>();
  if (!student) {
    return (
      <div className="space-y-5">
        {picker}
        <Empty>{isAdmin ? `No student with ID ${code}.` : "No student profile is linked to this login yet."}</Empty>
      </div>
    );
  }

  const today = todayLocal();
  const [y, m] = today.split("-").map(Number);
  const monthStart = `${today.slice(0, 7)}-01`;
  const nextMonth = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);

  const [snapRes, attRes, photoRes] = await Promise.all([
    supabase.from("lichess_snapshots").select("*").eq("student_id", student.id).maybeSingle<Snapshot>(),
    supabase
      .from("attendance")
      .select("class_date, status")
      .eq("student_id", student.id)
      .gte("class_date", monthStart)
      .lt("class_date", nextMonth),
    student.photo_url ? supabase.storage.from(PHOTO_BUCKET).createSignedUrl(student.photo_url, 60 * 60) : null,
  ]);

  // Smart sync: only when the cached snapshot is missing/stale (15-min cooldown).
  let snapshot = snapRes.data;
  let syncNote: string | null = null;
  const lichessUser = student.lichess_username?.trim();
  if (lichessUser && isStale(snapshot, lichessUser)) {
    const res = await syncLichessSnapshot(student.id, lichessUser);
    if (res.ok) snapshot = res.snapshot;
    else {
      syncNote = res.rateLimited ? "Lichess is busy right now — showing saved data." : "Couldn't reach Lichess — showing saved data.";
      if (snapshot?.ratings_json?.username !== lichessUser.toLowerCase()) snapshot = null;
    }
  }

  const attendance = new Map((attRes.data ?? []).map((r) => [r.class_date as string, r.status as AttendanceStatus]));
  const hasLichess = !!(lichessUser && snapshot && !snapshot.ratings_json.notFound);

  return (
    <div className="space-y-5 md:space-y-6">
      {picker}
      <Hero student={student} photo={photoRes?.data?.signedUrl ?? null} />

      <div className="grid gap-5 md:grid-cols-2 md:gap-6">
        <NoteCard
          tone="green"
          icon={<MessageSquareQuote size={18} />}
          title="Coach's Note"
          text={student.coach_note}
          empty="No note from the coach yet."
        />
        <NoteCard tone="gold" icon={<BookOpen size={18} />} title="Homework" text={student.homework} empty="No homework assigned right now." />
      </div>

      <LichessCard username={lichessUser ?? null} snapshot={snapshot} note={syncNote} today={today} />

      {hasLichess && snapshot && (
        <section className={card}>
          <SectionTitle icon={<LineChartIcon size={18} />} title="Rating History" />
          <RatingChart
            history={snapshot.rating_history_json ?? {}}
            perfs={PERFS.filter((p) => snapshot.rating_history_json?.[p]?.length || snapshot.ratings_json.perfs?.[p])}
            today={today}
          />
        </section>
      )}

      <AttendanceCard records={attendance} year={y} month={m} today={today} />
    </div>
  );
}

// --- building blocks ---------------------------------------------------------

function SectionTitle({ icon, title, aside }: { icon: ReactNode; title: string; aside?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <h2 className="flex items-center gap-2.5 font-display text-2xl font-semibold leading-snug text-primary">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-container-low text-secondary">{icon}</span>
        {title}
      </h2>
      {aside}
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className={`${card} py-16 text-center text-body-muted`}>{children}</p>;
}

function StudentPicker({ students, current }: { students: { student_code: string; full_name: string }[]; current: string }) {
  return (
    <form
      action="/dashboard"
      className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-outline-variant bg-surface-white/70 px-4 py-3 text-sm"
    >
      <span className="font-medium text-primary">Admin preview</span>
      <select
        name="student"
        defaultValue={current}
        className="min-w-0 flex-1 rounded-lg border border-border-warm bg-surface-white px-3 py-2 text-sm focus:border-secondary focus:outline-none sm:flex-none"
      >
        <option value="">Select a student…</option>
        {students.map((s) => (
          <option key={s.student_code} value={s.student_code}>
            {s.student_code} · {s.full_name}
          </option>
        ))}
      </select>
      <button type="submit" className="btn-primary !px-4 !py-2 text-sm">
        View
      </button>
    </form>
  );
}

function Hero({ student: s, photo }: { student: Student; photo: string | null }) {
  const place = [s.city, s.state, s.country].filter(Boolean).join(", ");
  const meta: [ReactNode, string, ReactNode][] = [
    [<IdCard key="i" size={14} />, "ID", s.student_code],
    [<CalendarDays key="c" size={14} />, "Joined", fmtDate(s.date_joined)],
  ];
  if (s.age) meta.push([<Cake key="a" size={14} />, "Age", s.age]);
  if (s.parent_name) meta.push([<Users key="p" size={14} />, "Parent", s.parent_name]);
  if (place) meta.push([<MapPin key="l" size={14} />, "", place]);

  return (
    <section className={`${card} animate-fade-up relative overflow-hidden`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- decorative static svg */}
      <img
        src="/knight-watermark.svg"
        alt=""
        aria-hidden
        className="pointer-events-none absolute -right-6 -bottom-12 h-40 w-40 select-none opacity-[0.035]"
      />
      <div className="relative flex flex-col gap-5 md:flex-row md:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-4 md:gap-5">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
            <img
              src={photo}
              alt={s.full_name}
              className="h-20 w-20 shrink-0 rounded-full object-cover ring-4 ring-surface-container-low md:h-24 md:w-24"
            />
          ) : (
            <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-surface-container-low text-outline ring-4 ring-surface-container-low md:h-24 md:w-24">
              <UserRound size={34} />
            </span>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="font-display text-3xl font-semibold leading-tight text-primary md:text-4xl">{s.full_name}</h1>
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${LEVEL_BADGE[s.level]}`}>{s.level}</span>
            </div>
            <ul className="mt-3 flex flex-wrap gap-2">
              {meta.map(([icon, label, value], i) => (
                <li
                  key={i}
                  className="inline-flex items-center gap-1.5 rounded-full bg-surface-container-low px-3 py-1 text-xs text-on-surface-variant"
                >
                  <span className="text-outline">{icon}</span>
                  {label && <span className="text-body-muted">{label}</span>}
                  <span className="font-medium tabular-nums text-heading-dark">{value}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        {(s.lichess_username || s.fide_id) && (
          <div className="flex shrink-0 flex-wrap gap-2 md:flex-col md:items-stretch">
            {s.lichess_username && (
              <a
                href={`https://lichess.org/@/${encodeURIComponent(s.lichess_username)}`}
                target="_blank"
                rel="noreferrer"
                className="btn-secondary !px-4 !py-2 text-sm"
              >
                Lichess · {s.lichess_username} <ExternalLink size={14} />
              </a>
            )}
            {s.fide_id && (
              <a
                href={`https://ratings.fide.com/profile/${encodeURIComponent(s.fide_id)}`}
                target="_blank"
                rel="noreferrer"
                className="btn-secondary !px-4 !py-2 text-sm"
              >
                FIDE · {s.fide_id} <ExternalLink size={14} />
              </a>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

const NOTE_TONE = {
  green: { box: "border-l-secondary bg-secondary-container/25", icon: "bg-secondary-container text-on-secondary-fixed-variant" },
  gold: { box: "border-l-on-tertiary-container bg-tertiary-fixed/30", icon: "bg-tertiary-fixed text-on-tertiary-fixed-variant" },
} as const;

function NoteCard({
  tone,
  icon,
  title,
  text,
  empty,
}: {
  tone: keyof typeof NOTE_TONE;
  icon: ReactNode;
  title: string;
  text: string | null;
  empty: string;
}) {
  const t = NOTE_TONE[tone];
  return (
    <section className={`editorial-shadow rounded-2xl border border-border-warm border-l-4 p-5 md:p-6 ${t.box}`}>
      <h2 className="mb-3 flex items-center gap-2.5 font-display text-xl font-semibold text-primary">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${t.icon}`}>{icon}</span>
        {title}
      </h2>
      <p className={`whitespace-pre-line text-[15px] leading-relaxed ${text ? "text-on-surface" : "italic text-body-muted"}`}>
        {text || empty}
      </p>
    </section>
  );
}

function DeltaPill({ value }: { value: number | null }) {
  const cls =
    value === null || value === 0
      ? "bg-surface-container text-body-muted"
      : value > 0
        ? "bg-secondary-container text-on-secondary-fixed-variant"
        : "bg-error-container text-on-error-container";
  const text = value === null ? "No graph yet" : `${value > 0 ? "+" : value < 0 ? "−" : "±"}${Math.abs(value)} · 30d`;
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${cls}`}>{text}</span>;
}

function LichessCard({
  username,
  snapshot,
  note,
  today,
}: {
  username: string | null;
  snapshot: Snapshot | null;
  note: string | null;
  today: string;
}) {
  const title = (
    <SectionTitle
      icon={<TrendingUp size={18} />}
      title="Lichess Progress"
      aside={
        snapshot?.last_synced_at && (
          <span className="rounded-full bg-surface-container-low px-2.5 py-1 text-xs text-body-muted">
            Updated {minutesAgo(snapshot.last_synced_at)}
          </span>
        )
      }
    />
  );
  const body = (msg: string) => (
    <section className={card}>
      {title}
      <p className="py-10 text-center text-sm text-body-muted">{msg}</p>
    </section>
  );

  if (!username) return body("No Lichess account linked yet. Ask your coach to add one.");
  if (!snapshot) return body(note ?? "Lichess data isn't available yet.");
  if (snapshot.ratings_json.notFound) return body(`Lichess account “${username}” was not found.`);

  const perfs = snapshot.ratings_json.perfs ?? {};
  const history = snapshot.rating_history_json ?? {};
  const shown = PERFS.filter((p) => perfs[p] || history[p]?.length);
  const from30 = daysBefore(today, 30);
  const { wins, losses, draws, games_last_30_days: games } = snapshot;
  const pct = (n: number) => `${games ? (n / games) * 100 : 0}%`;

  return (
    <section className={card}>
      {title}
      {note && <p className="mb-4 rounded-lg bg-tertiary-fixed px-3 py-2 text-xs text-on-tertiary-fixed-variant">{note}</p>}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">
        {shown.map((p) => {
          const r = perfs[p];
          const d = history[p]?.length ? delta(windowPoints(history[p], from30, today)) : null;
          return (
            <div key={p} className="rounded-xl border border-border-warm bg-surface-white p-4">
              <div className="text-xs font-medium uppercase tracking-wide text-body-muted">{PERF_LABEL[p]}</div>
              <div className="mt-1 font-sans text-3xl font-semibold tabular-nums text-primary">
                {r ? r.rating : "—"}
                {r?.prov && <span className="ml-0.5 text-lg text-outline" title="Provisional rating">?</span>}
              </div>
              <div className="mt-2">
                <DeltaPill value={d} />
              </div>
            </div>
          );
        })}
        {!shown.length && <p className="col-span-full text-sm text-body-muted">No rated games yet.</p>}
      </div>

      <div className="mt-6 grid grid-cols-2 gap-5 border-t border-border-warm pt-5 sm:grid-cols-3">
        <Stat label="Games · 30 days" value={games} />
        <Stat label="Active days" value={<>{snapshot.active_days_last_30}<span className="text-base text-outline">/30</span></>} />
        <div className="col-span-2 sm:col-span-1">
          <div className="text-xs font-medium uppercase tracking-wide text-body-muted">Win / Loss / Draw</div>
          <div className="mt-1 font-sans text-2xl font-semibold tabular-nums text-heading-dark">
            <span className="text-secondary">{wins}</span>
            <span className="mx-1 text-outline-variant">/</span>
            <span className="text-error">{losses}</span>
            <span className="mx-1 text-outline-variant">/</span>
            <span className="text-body-muted">{draws}</span>
          </div>
          <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-surface-container">
            <span className="bg-secondary" style={{ width: pct(wins) }} />
            <span className="bg-error" style={{ width: pct(losses) }} />
            <span className="bg-outline-variant" style={{ width: pct(draws) }} />
          </div>
        </div>
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <div className="text-xs font-medium uppercase tracking-wide text-body-muted">{label}</div>
      <div className="mt-1 font-sans text-2xl font-semibold tabular-nums text-primary">{value}</div>
    </div>
  );
}

const STATUS_STYLE: Record<AttendanceStatus, string> = {
  present: "bg-secondary text-on-secondary",
  absent: "bg-error-container text-on-error-container",
  no_class: "bg-surface-container-highest text-outline",
};
const STATUS_PILL: Record<AttendanceStatus, { label: string; cls: string; dot: string }> = {
  present: { label: "Present", cls: "bg-secondary-container/60 text-on-secondary-fixed-variant", dot: "bg-secondary" },
  absent: { label: "Absent", cls: "bg-error-container/70 text-on-error-container", dot: "bg-error" },
  no_class: { label: "No class", cls: "bg-surface-container text-on-surface-variant", dot: "bg-outline" },
};

function AttendanceCard({
  records,
  year,
  month,
  today,
}: {
  records: Map<string, AttendanceStatus>;
  year: number;
  month: number;
  today: string;
}) {
  const count = (s: AttendanceStatus) => [...records.values()].filter((v) => v === s).length;
  const present = count("present");
  const absent = count("absent");
  const rate = present + absent ? Math.round((present / (present + absent)) * 100) : null;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const lead = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const label = new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  const pad = (n: number) => String(n).padStart(2, "0");

  return (
    <section className={card}>
      <SectionTitle
        icon={<CalendarDays size={18} />}
        title="Attendance"
        aside={<span className="text-sm font-medium text-body-muted">{label}</span>}
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {(["present", "absent", "no_class"] as const).map((s) => (
          <span key={s} className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm ${STATUS_PILL[s].cls}`}>
            <span className={`h-2 w-2 rounded-full ${STATUS_PILL[s].dot}`} />
            {STATUS_PILL[s].label}
            <span className="font-semibold tabular-nums">{count(s)}</span>
          </span>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_1fr] lg:gap-10">
        <div className="w-full max-w-sm">
          <div className="grid grid-cols-7 gap-1.5 text-center text-xs">
            {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
              <div key={i} className="pb-1 font-semibold text-body-muted">
                {d}
              </div>
            ))}
            {Array.from({ length: lead }, (_, i) => (
              <div key={`l${i}`} />
            ))}
            {Array.from({ length: days }, (_, i) => {
              const iso = `${year}-${pad(month)}-${pad(i + 1)}`;
              const st = records.get(iso);
              return (
                <div
                  key={iso}
                  title={st ? STATUS_PILL[st].label : undefined}
                  className={`flex aspect-square items-center justify-center rounded-lg text-[13px] tabular-nums ${
                    st ? `${STATUS_STYLE[st]} font-semibold` : "bg-surface-container-low/60 text-on-surface-variant"
                  } ${iso === today ? "ring-2 ring-primary ring-offset-1" : ""}`}
                >
                  {i + 1}
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-5 rounded-xl bg-surface-container-low p-5 lg:self-start">
          <div>
            <div className="text-xs font-medium uppercase tracking-wide text-body-muted">Attendance rate</div>
            <div className="mt-1 font-sans text-3xl font-semibold tabular-nums text-primary">
              {rate === null ? "—" : `${rate}%`}
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-container-high">
              <span className="block h-full rounded-full bg-secondary" style={{ width: `${rate ?? 0}%` }} />
            </div>
            <p className="mt-2 text-xs text-body-muted">
              {rate === null ? "No classes recorded yet this month." : `${present} of ${present + absent} classes attended`}
            </p>
          </div>
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-on-surface-variant">
            {(["present", "absent", "no_class"] as const).map((s) => (
              <li key={s} className="flex items-center gap-2">
                <span className={`h-3.5 w-3.5 rounded ${STATUS_STYLE[s]}`} /> {STATUS_PILL[s].label}
              </li>
            ))}
            <li className="flex items-center gap-2">
              <span className="h-3.5 w-3.5 rounded ring-2 ring-primary" /> Today
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}
