import { Suspense } from "react";
import Logo from "@/components/Logo";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import LogoutButton from "@/components/LogoutButton";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <>
      <header className="border-b border-border-warm bg-surface-white">
        <div className="mx-auto flex w-full max-w-container-max items-center justify-between gap-4 px-margin-mobile py-3 md:px-margin-desktop">
          <div className="flex items-center gap-6">
            <Link href="/admin" className="shrink-0">
              <Logo className="h-9 sm:h-11 md:h-14" priority />
            </Link>
            <nav className="flex gap-1 text-sm font-medium">
              <Link href="/admin" className="rounded-md px-3 py-2 text-primary hover:bg-surface-container-low">
                Students
              </Link>
              <Link href="/admin/attendance" className="rounded-md px-3 py-2 text-primary hover:bg-surface-container-low">
                Attendance
              </Link>
            </nav>
          </div>
          <Suspense fallback={null}>
            <UserMenu />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto w-full max-w-container-max flex-1 px-margin-mobile py-8 md:px-margin-desktop">
        {children}
      </main>
    </>
  );
}

async function UserMenu() {
  const user = await requireAdmin();
  return (
    <div className="flex items-center gap-4 text-sm text-body-muted">
      <span className="hidden sm:inline">{user.email}</span>
      <LogoutButton className="btn-secondary !px-4 !py-2 text-sm" />
    </div>
  );
}
