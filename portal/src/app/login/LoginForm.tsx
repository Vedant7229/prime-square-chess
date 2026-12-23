"use client";

import { useActionState, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { login, type LoginState } from "./actions";

type Mode = "student" | "admin";

const inputCls =
  "w-full rounded-lg border border-border-warm bg-surface-white px-4 py-3 text-on-surface placeholder:text-outline focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20 transition";

export default function LoginForm() {
  const next = useSearchParams().get("next") ?? "";
  const [state, action, pending] = useActionState<LoginState, FormData>(login, undefined);
  const [mode, setMode] = useState<Mode>(state?.mode ?? "student");
  const [show, setShow] = useState(false);
  const isStudent = mode === "student";

  return (
    <form action={action} className="space-y-5">
      <div role="tablist" className="grid grid-cols-2 rounded-lg bg-surface-container-low p-1 text-sm font-medium">
        {(["student", "admin"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={`rounded-md py-2 transition ${
              mode === m ? "bg-surface-white text-primary shadow-sm" : "text-body-muted hover:text-primary"
            }`}
          >
            {m === "student" ? "Student / Parent" : "Admin"}
          </button>
        ))}
      </div>

      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="next" value={next} />

      <div className="space-y-1.5">
        <label htmlFor="identifier" className="block text-sm font-medium text-heading-dark">
          {isStudent ? "Student ID" : "Email"}
        </label>
        <input
          key={mode}
          id="identifier"
          name="identifier"
          type={isStudent ? "text" : "email"}
          autoComplete={isStudent ? "username" : "email"}
          autoCapitalize={isStudent ? "characters" : "none"}
          placeholder={isStudent ? "PSCA-101" : "you@primesquarechess.com"}
          required
          className={`${inputCls} ${isStudent ? "uppercase placeholder:normal-case" : ""}`}
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="password" className="block text-sm font-medium text-heading-dark">
          Password
        </label>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            required
            className={`${inputCls} pr-12`}
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? "Hide password" : "Show password"}
            className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-outline hover:text-primary"
          >
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      </div>

      {state?.error && state.mode === mode && (
        <p role="alert" className="rounded-lg bg-error-container px-4 py-3 text-sm text-on-error-container">
          {state.error}
        </p>
      )}

      <button type="submit" disabled={pending} className="btn-primary w-full">
        {pending && <LoaderCircle size={18} className="animate-spin" />}
        {pending ? "Signing in…" : "Sign in"}
      </button>

      <p className="text-center text-xs text-body-muted">
        {isStudent
          ? "Your Student ID and password are shared by the academy. Forgot it? Contact your coach."
          : "Admin access is restricted to academy staff."}
      </p>
    </form>
  );
}
