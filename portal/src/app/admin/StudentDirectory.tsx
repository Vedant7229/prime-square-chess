"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Eye, KeyRound, Pencil, Plus, RefreshCw, Search, Square, Trash2, UserRound } from "lucide-react";
import { LEVELS, LEVEL_BADGE, type StudentRow } from "@/lib/students";
import { inputCls } from "@/components/ui";
import StudentForm from "./StudentForm";
import PasswordDialog from "./PasswordDialog";
import DeleteStudentDialog from "./DeleteStudentDialog";
import { useLichessSync } from "./useLichessSync";

type Fide = "all" | "yes" | "no";
type Dialog =
  | { kind: "add" }
  | { kind: "edit"; student: StudentRow }
  | { kind: "password"; student: StudentRow }
  | { kind: "delete"; student: StudentRow }
  | null;


export default function StudentDirectory({
  students,
  suggestedCode,
  portalUrl,
}: {
  students: StudentRow[];
  suggestedCode: string;
  portalUrl: string;
}) {
  const [q, setQ] = useState("");
  const [level, setLevel] = useState("all");
  const [fide, setFide] = useState<Fide>("all");
  const [dialog, setDialog] = useState<Dialog>(null);
  const close = () => setDialog(null);
  const sync = useLichessSync();
  const linked = students.filter((s) => s.lichess_username);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return students.filter((s) => {
      if (level !== "all" && s.level !== level) return false;
      if (fide === "yes" && !s.fide_id) return false;
      if (fide === "no" && s.fide_id) return false;
      if (!needle) return true;
      return [s.student_code, s.full_name, s.parent_name, s.city, s.lichess_username, s.fide_id]
        .some((v) => v?.toLowerCase().includes(needle));
    });
  }, [students, q, level, fide]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-semibold text-primary">Students</h1>
          <p className="text-sm text-body-muted">
            {filtered.length} of {students.length} students
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {sync.bulk && <span className="text-sm text-body-muted">{sync.bulk}</span>}
          {sync.bulkRunning ? (
            <button type="button" className="btn-secondary" onClick={sync.cancel}>
              <Square size={16} /> Stop
            </button>
          ) : (
            <button
              type="button"
              className="btn-secondary"
              disabled={!linked.length}
              onClick={() => sync.syncAll(linked)}
              title="Sync every linked Lichess account, one at a time"
            >
              <RefreshCw size={16} /> Sync all
            </button>
          )}
          <button type="button" className="btn-primary" onClick={() => setDialog({ kind: "add" })}>
            <Plus size={18} /> Add student
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-60 flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-outline" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, ID, parent, city, Lichess…"
            className={`${inputCls} pl-9`}
          />
        </div>
        <select value={level} onChange={(e) => setLevel(e.target.value)} className={`${inputCls} w-auto`}>
          <option value="all">All levels</option>
          {LEVELS.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
        <select value={fide} onChange={(e) => setFide(e.target.value as Fide)} className={`${inputCls} w-auto`}>
          <option value="all">FIDE: any</option>
          <option value="yes">Has FIDE ID</option>
          <option value="no">No FIDE ID</option>
        </select>
      </div>

      <div className="editorial-shadow ghost-border overflow-x-auto rounded-2xl bg-surface-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border-warm bg-surface-container-low text-xs uppercase tracking-wide text-body-muted">
            <tr>
              <th className="px-4 py-3">Student</th>
              <th className="px-4 py-3">Level</th>
              <th className="px-4 py-3">Age</th>
              <th className="px-4 py-3">Parent</th>
              <th className="px-4 py-3">City</th>
              <th className="px-4 py-3">Lichess</th>
              <th className="px-4 py-3">FIDE</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-warm">
            {filtered.map((s) => (
              <tr key={s.id} className="hover:bg-surface-container-lowest">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    {s.photo_signed_url ? (
                      // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
                      <img src={s.photo_signed_url} alt="" className="h-10 w-10 rounded-full object-cover" />
                    ) : (
                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-container text-outline">
                        <UserRound size={18} />
                      </span>
                    )}
                    <div className="min-w-40">
                      <div className="font-medium text-heading-dark">{s.full_name}</div>
                      <div className="text-xs text-body-muted">
                        {s.student_code}
                        {!s.auth_user_id && <span className="ml-2 text-error">· no login</span>}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${LEVEL_BADGE[s.level]}`}>{s.level}</span>
                </td>
                <td className="px-4 py-3">{s.age ?? "—"}</td>
                <td className="px-4 py-3">{s.parent_name ?? "—"}</td>
                <td className="px-4 py-3">{s.city ?? "—"}</td>
                <td className="px-4 py-3">
                  {s.lichess_username ? (
                    <a
                      href={`https://lichess.org/@/${encodeURIComponent(s.lichess_username)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-secondary hover:underline"
                    >
                      {s.lichess_username}
                    </a>
                  ) : null}
                  {s.lichess_username && sync.status[s.id] && (
                    <div className={`text-xs ${sync.status[s.id].ok ? "text-secondary" : "text-error"}`}>
                      {sync.status[s.id].text}
                    </div>
                  )}
                  {s.lichess_username ? null : (
                    "—"
                  )}
                </td>
                <td className="px-4 py-3">
                  {s.fide_id ? (
                    <a
                      href={`https://ratings.fide.com/profile/${encodeURIComponent(s.fide_id)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-secondary hover:underline"
                    >
                      {s.fide_id}
                    </a>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1">
                    {s.lichess_username && (
                      <IconBtn
                        label="Sync Lichess"
                        disabled={sync.busy[s.id] || sync.bulkRunning}
                        onClick={() => sync.syncOne(s)}
                      >
                        <RefreshCw size={16} className={sync.busy[s.id] ? "animate-spin" : ""} />
                      </IconBtn>
                    )}
                    <Link
                      href={`/dashboard?student=${encodeURIComponent(s.student_code)}`}
                      title="Preview dashboard"
                      aria-label="Preview dashboard"
                      className="rounded-md p-2 text-primary hover:bg-surface-container-low"
                    >
                      <Eye size={16} />
                    </Link>
                    <IconBtn label="Edit" onClick={() => setDialog({ kind: "edit", student: s })}>
                      <Pencil size={16} />
                    </IconBtn>
                    <IconBtn
                      label={s.auth_user_id ? "Reset password" : "Set password"}
                      onClick={() => setDialog({ kind: "password", student: s })}
                    >
                      <KeyRound size={16} />
                    </IconBtn>
                    <IconBtn
                      label="Delete student"
                      danger
                      onClick={() => setDialog({ kind: "delete", student: s })}
                    >
                      <Trash2 size={16} />
                    </IconBtn>
                  </div>
                </td>
              </tr>
            ))}
            {!filtered.length && (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center text-body-muted">
                  {students.length ? "No students match these filters." : "No students yet — add your first one."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {dialog?.kind === "add" && <StudentForm suggestedCode={suggestedCode} portalUrl={portalUrl} onClose={close} />}
      {dialog?.kind === "edit" && (
        <StudentForm key={dialog.student.id} student={dialog.student} portalUrl={portalUrl} onClose={close} />
      )}
      {dialog?.kind === "password" && <PasswordDialog student={dialog.student} portalUrl={portalUrl} onClose={close} />}
      {dialog?.kind === "delete" && <DeleteStudentDialog student={dialog.student} onClose={close} />}
    </div>
  );
}

function IconBtn({
  label,
  onClick,
  disabled,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={`rounded-md p-2 disabled:opacity-40 ${
        danger ? "text-error hover:bg-error-container/60" : "text-primary hover:bg-surface-container-low"
      }`}
    >
      {children}
    </button>
  );
}
