"use client";

import { useMemo, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CheckCheck, LoaderCircle, Save } from "lucide-react";
import { LEVELS, type AttendanceStatus, type Level } from "@/lib/students";
import { ErrorNote, inputCls, labelCls } from "@/components/ui";
import { saveAttendance } from "../actions";

type S = { id: string; student_code: string; full_name: string; level: Level };

const OPTIONS: { value: AttendanceStatus; label: string; on: string }[] = [
  { value: "present", label: "Present", on: "bg-secondary text-on-secondary" },
  { value: "absent", label: "Absent", on: "bg-error text-on-error" },
  { value: "no_class", label: "No class", on: "bg-outline text-surface-white" },
];

export default function RollCall({
  classDate,
  today,
  initialLevel,
  students,
  initial,
}: {
  classDate: string;
  today: string;
  initialLevel: string;
  students: S[];
  initial: Record<string, AttendanceStatus>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [level, setLevel] = useState(initialLevel);
  const [marks, setMarks] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();
  const [pending, start] = useTransition();

  const visible = useMemo(
    () => (level === "all" ? students : students.filter((s) => s.level === level)),
    [students, level],
  );
  const dirty = Object.keys(marks).filter((id) => marks[id] !== saved[id]);
  const counts = OPTIONS.map((o) => visible.filter((s) => marks[s.id] === o.value).length);
  const unmarked = visible.filter((s) => !marks[s.id]).length;

  const navigate = (next: { date?: string; level?: string }) => {
    const p = new URLSearchParams({ date: next.date ?? classDate });
    const lv = next.level ?? level;
    if (lv !== "all") p.set("level", lv);
    router.replace(`${pathname}?${p}`, { scroll: false });
  };

  const changeDate = (d: string) => {
    if (dirty.length && !confirm("Discard unsaved changes for this date?")) return;
    navigate({ date: d });
  };

  const markAll = () =>
    setMarks((m) => ({ ...m, ...Object.fromEntries(visible.map((s) => [s.id, "present" as const])) }));

  const save = () => {
    setMsg(undefined);
    const entries = dirty.map((id) => ({ student_id: id, status: marks[id] }));
    start(async () => {
      const res = await saveAttendance(classDate, entries);
      if (!res.ok) return setMsg({ ok: false, text: res.error });
      setSaved(marks);
      setMsg({ ok: true, text: `Saved ${res.saved} record${res.saved === 1 ? "" : "s"}.` });
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-4xl font-semibold text-primary">Attendance</h1>
        <p className="text-sm text-body-muted">Batch roll call — mark everyone, then save once.</p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label>
          <span className={labelCls}>Class date</span>
          <input
            type="date"
            value={classDate}
            max={today}
            onChange={(e) => e.target.value && changeDate(e.target.value)}
            className={`${inputCls} w-auto`}
          />
        </label>
        <label>
          <span className={labelCls}>Level</span>
          <select
            value={level}
            onChange={(e) => {
              setLevel(e.target.value);
              navigate({ level: e.target.value });
            }}
            className={`${inputCls} w-auto`}
          >
            <option value="all">All levels</option>
            {LEVELS.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
        <div className="ml-auto flex gap-3">
          <button type="button" onClick={markAll} disabled={!visible.length} className="btn-secondary">
            <CheckCheck size={18} /> Mark all present
          </button>
          <button type="button" onClick={save} disabled={pending || !dirty.length} className="btn-primary">
            {pending ? <LoaderCircle size={18} className="animate-spin" /> : <Save size={18} />}
            Save{dirty.length ? ` (${dirty.length})` : ""}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-4 text-sm text-body-muted">
        {OPTIONS.map((o, i) => (
          <span key={o.value}>
            {o.label}: <strong className="text-heading-dark">{counts[i]}</strong>
          </span>
        ))}
        <span>
          Unmarked: <strong className="text-heading-dark">{unmarked}</strong>
        </span>
      </div>

      {msg &&
        (msg.ok ? (
          <p role="status" className="rounded-lg bg-secondary-container px-4 py-3 text-sm text-on-secondary-container">
            {msg.text}
          </p>
        ) : (
          <ErrorNote>{msg.text}</ErrorNote>
        ))}

      <div className="editorial-shadow ghost-border divide-y divide-border-warm rounded-2xl bg-surface-white">
        {visible.map((s) => (
          <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div>
              <div className="font-medium text-heading-dark">{s.full_name}</div>
              <div className="text-xs text-body-muted">
                {s.student_code} · {s.level}
                {marks[s.id] !== saved[s.id] && <span className="ml-2 text-tertiary-container">· unsaved</span>}
              </div>
            </div>
            <div role="radiogroup" aria-label={`Attendance for ${s.full_name}`} className="flex rounded-lg bg-surface-container-low p-1 text-sm font-medium">
              {OPTIONS.map((o) => {
                const active = marks[s.id] === o.value;
                return (
                  <button
                    key={o.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setMarks((m) => ({ ...m, [s.id]: o.value }))}
                    className={`rounded-md px-3 py-1.5 transition ${active ? `${o.on} shadow-sm` : "text-body-muted hover:text-primary"}`}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        {!visible.length && (
          <p className="px-4 py-12 text-center text-body-muted">
            {students.length ? "No students at this level." : "No students yet — add them on the Students page."}
          </p>
        )}
      </div>
    </div>
  );
}
