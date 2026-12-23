"use client";

import { useState, useTransition } from "react";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { MIN_PASSWORD, whatsappMessage, type StudentRow } from "@/lib/students";
import { CopyCredentials, ErrorNote, Field, Modal, inputCls } from "@/components/ui";
import { setStudentPassword } from "./actions";

export default function PasswordDialog({
  student,
  portalUrl,
  onClose,
}: {
  student: StudentRow;
  portalUrl: string;
  onClose: () => void;
}) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();
  const [pending, start] = useTransition();
  const verb = student.auth_user_id ? "Reset" : "Set";

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(undefined);
    start(async () => {
      const res = await setStudentPassword(student.id, password);
      if (!res.ok) return setError(res.error);
      setDone(whatsappMessage(portalUrl, res.code, password));
    });
  };

  return (
    <Modal title={`${verb} password`} onClose={onClose}>
      {done ? (
        <div className="space-y-4">
          <p className="text-sm text-body-muted">Password updated for {student.full_name}.</p>
          <CopyCredentials message={done} />
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <p className="text-sm text-body-muted">
            {student.full_name} · <span className="font-medium text-primary">{student.student_code}</span>
          </p>
          <PasswordInput value={password} onChange={setPassword} label="New password" />
          {error && <ErrorNote>{error}</ErrorNote>}
          <button type="submit" disabled={pending || password.length < MIN_PASSWORD} className="btn-primary w-full">
            {pending && <LoaderCircle size={18} className="animate-spin" />}
            {verb} password
          </button>
        </form>
      )}
    </Modal>
  );
}

export function PasswordInput({
  value,
  onChange,
  label,
  name,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  name?: string;
}) {
  const [show, setShow] = useState(true);
  return (
    <Field label={label}>
      <div className="relative">
        <input
          name={name}
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="new-password"
          minLength={MIN_PASSWORD}
          required
          placeholder={`At least ${MIN_PASSWORD} characters`}
          className={`${inputCls} pr-11`}
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Hide password" : "Show password"}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-outline hover:text-primary"
        >
          {show ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
    </Field>
  );
}
