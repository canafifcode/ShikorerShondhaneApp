import Link from "next/link";
import { Suspense } from "react";
import { getSession } from "@/lib/auth";
import { Logo } from "@/components/logo";
import { logout } from "./login/actions";

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <header className="border-b border-stone-200 bg-white">
        <nav className="mx-auto flex max-w-5xl items-center gap-6 px-4 py-3">
          <Link href="/" className="flex items-center gap-2 font-semibold text-emerald-800">
            <Logo size={36} preload />
            Shikorer Shondhane
          </Link>
          <Link href="/events" className="text-sm text-stone-600 hover:text-stone-900">
            Events
          </Link>
          <Link href="/tree" className="text-sm text-stone-600 hover:text-stone-900">
            Family tree
          </Link>
          <div className="ml-auto flex items-center gap-4 text-sm">
            <Suspense fallback={null}>
              <UserNav />
            </Suspense>
          </div>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10">{children}</main>
    </>
  );
}

async function UserNav() {
  const session = await getSession();

  if (session) {
    return (
      <>
        <Link href="/account" className="text-stone-600 hover:text-stone-900">
          {session.profile.full_name || "My account"}
        </Link>
        <form action={logout}>
          <button className="text-stone-500 hover:text-stone-900">Log out</button>
        </form>
      </>
    );
  }

  return (
    <>
      <Link href="/login" className="text-stone-600 hover:text-stone-900">
        Log in
      </Link>
      <Link
        href="/signup"
        className="rounded-md bg-emerald-700 px-3 py-1.5 font-medium text-white hover:bg-emerald-800"
      >
        Join
      </Link>
    </>
  );
}
