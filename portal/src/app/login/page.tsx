import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Logo from "@/components/Logo";
import LoginForm from "./LoginForm";

export const metadata: Metadata = { title: "Sign in | Prime Square Chess Academy" };

export default function LoginPage() {
  return (
    <main className="gradient-mesh relative flex flex-1 items-center justify-center overflow-hidden px-margin-mobile py-16">
      <Image
        src="/knight-watermark.svg"
        alt=""
        aria-hidden
        width={520}
        height={520}
        className="pointer-events-none absolute -right-24 -bottom-24 opacity-[0.04] select-none"
      />
      <div className="animate-fade-up relative w-full max-w-md">
        <div className="mb-8 flex flex-col items-center text-center">
          <Logo className="mb-8 h-16 md:h-20" priority />
          <h1 className="font-display text-4xl font-semibold text-primary">Student Portal</h1>
          <p className="mt-2 text-body-muted">Sign in to view progress, homework and attendance.</p>
        </div>
        <div className="editorial-shadow ghost-border rounded-2xl bg-surface-white p-6 md:p-8">
          <Suspense fallback={<div className="h-[22rem]" />}>
            <LoginForm />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
