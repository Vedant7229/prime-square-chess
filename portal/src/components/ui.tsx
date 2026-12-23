"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Check, Copy, X } from "lucide-react";

export const inputCls =
  "w-full rounded-lg border border-border-warm bg-surface-white px-3 py-2.5 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20 transition";

export const labelCls = "block text-xs font-medium uppercase tracking-wide text-body-muted mb-1";

export function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className={labelCls}>{label}</span>
      {children}
    </label>
  );
}

export function Modal({
  title,
  onClose,
  children,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-primary/40 p-4 backdrop-blur-sm md:p-10"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`editorial-shadow ghost-border animate-fade-up w-full rounded-2xl bg-surface-white ${wide ? "max-w-3xl" : "max-w-md"}`}
      >
        <div className="flex items-center justify-between border-b border-border-warm px-6 py-4">
          <h2 className="font-display text-2xl font-semibold text-primary">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-outline hover:text-primary">
            <X size={20} />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-lg bg-error-container px-4 py-3 text-sm text-on-error-container">
      {children}
    </p>
  );
}

/** WhatsApp-ready credentials with one-click copy. */
export function CopyCredentials({ message }: { message: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(message);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="space-y-3">
      <pre className="whitespace-pre-wrap rounded-lg bg-surface-container-low p-4 font-sans text-sm text-on-surface">
        {message}
      </pre>
      <button type="button" onClick={copy} className="btn-primary w-full">
        {copied ? <Check size={18} /> : <Copy size={18} />}
        {copied ? "Copied!" : "Copy for WhatsApp"}
      </button>
    </div>
  );
}
