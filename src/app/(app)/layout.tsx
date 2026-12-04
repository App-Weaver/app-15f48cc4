import Link from "next/link";
import { Logo } from "@/components/Logo";
import { NotificationBell } from "@/components/NotificationBell";
import { notificationState } from "@/lib/data";
import { MobileNav, NavLinks } from "@/components/NavLinks";
import { SignOutButton } from "@/components/SignOutButton";
import { requireUser } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const { unread, latestId } = await notificationState(user.id, Number.MAX_SAFE_INTEGER);
  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="relative mx-auto flex w-full max-w-6xl items-center gap-6 px-4 py-3">
          <Logo href="/dashboard" />
          <NavLinks />
          <div className="ml-auto flex items-center gap-4">
            <NotificationBell unread={unread} latestId={latestId} />
            <div className="hidden items-center gap-4 lg:flex">
              <Link href="/profile" className="text-sm font-medium text-slate-700 hover:text-slate-900">
                {user.name}
              </Link>
              <SignOutButton />
            </div>
            <MobileNav userName={user.name} />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
    </div>
  );
}
