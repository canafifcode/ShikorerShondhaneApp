import Link from "next/link";
import { Suspense } from "react";
import { IdleTimeout } from "@/components/idle-timeout";
import { getSession } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import type { Messages } from "@/lib/i18n";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { MobileMenu } from "@/components/mobile-menu";
import { I18nProvider, LanguageSwitch } from "@/components/i18n";
import { logout } from "./login/actions";

const link =
  "rounded-md px-1 py-1 text-stone-600 underline-offset-[6px] decoration-emerald-600/60 decoration-2 hover:text-stone-900 hover:underline";
/** Links in the small-screen menu: full-width rows. */
const row = "block rounded-md px-3 py-2 text-sm text-stone-700 hover:bg-stone-100";

// The language comes from a cookie, so everything inside reads it while streaming in.
export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<HeaderShell />}>
      <LocalizedSite>{children}</LocalizedSite>
    </Suspense>
  );
}

async function LocalizedSite({ children }: { children: React.ReactNode }) {
  const { lang, t } = await getI18n();
  const nav = t.common.nav;
  return (
    <I18nProvider lang={lang}>
      <header className="site sticky top-0 z-30 bg-white/90 backdrop-blur supports-[backdrop-filter]:bg-white/75">
        <nav className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-2.5 sm:gap-6">
          <Link href="/" className="flex min-w-0 items-center gap-2.5 text-emerald-800">
            <Logo size={44} preload className="shrink-0" />
            <span className="font-display truncate text-xl leading-none">{t.common.siteName}</span>
          </Link>
          <div className="hidden items-center gap-5 text-[0.95rem] sm:flex">
            <Link href="/events" className={link}>
              {nav.events}
            </Link>
            <Link href="/tree" className={link}>
              {nav.tree}
            </Link>
          </div>
          <div className="ml-auto hidden items-center gap-4 text-sm sm:flex">
            <Suspense fallback={null}>
              <UserNav nav={nav} />
            </Suspense>
            <LanguageSwitch />
          </div>
          <ThemeToggle className="ml-auto sm:ml-0" label={t.common.theme} />
          <MobileMenu label={nav.menu}>
            <Link href="/events" className={row}>
              {nav.events}
            </Link>
            <Link href="/tree" className={row}>
              {nav.tree}
            </Link>
            <div className="my-2 border-t border-stone-100" />
            <Suspense fallback={null}>
              <UserNav nav={nav} compact />
            </Suspense>
            <div className="mt-2 border-t border-stone-100 px-1 pt-3">
              <LanguageSwitch className="w-full" />
            </div>
          </MobileMenu>
          <Suspense fallback={null}>
            <AdminButton label={nav.admin} />
          </Suspense>
          <Suspense fallback={null}>
            <SignedInTimeout />
          </Suspense>
        </nav>
        <div className="kantha opacity-80" aria-hidden="true" />
      </header>
      <main className="site mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:py-12">{children}</main>
      <footer className="site mt-8">
        <div className="mx-auto max-w-5xl px-4">
          <div className="kantha opacity-60" aria-hidden="true" />
        </div>
        <div className="mx-auto flex max-w-5xl flex-col items-center gap-3 px-4 py-8 text-center sm:flex-row sm:justify-between sm:text-left">
          <Link href="/" className="flex items-center gap-2.5 text-emerald-800">
            <Logo size={32} className="shrink-0" />
            <span className="font-display text-lg leading-none">{t.common.siteName}</span>
          </Link>
          <nav className="flex gap-5 text-sm text-stone-500">
            <Link href="/events" className="hover:text-stone-900">
              {nav.events}
            </Link>
            <Link href="/tree" className="hover:text-stone-900">
              {nav.tree}
            </Link>
            <Link href="/about" className="hover:text-stone-900">
              {nav.about}
            </Link>
          </nav>
        </div>
      </footer>
    </I18nProvider>
  );
}

/** Shown for a moment while the page starts streaming. */
function HeaderShell() {
  return (
    <header className="sticky top-0 z-30 bg-white/90">
      <div className="mx-auto flex h-[64px] max-w-5xl items-center px-4">
        <Logo size={44} preload />
      </div>
    </header>
  );
}

/** Small top-right shortcut to the admin panel, only for approved admins. The panel checks again itself. */
async function AdminButton({ label }: { label: string }) {
  const session = await getSession();
  if (session?.profile.role !== "admin" || session.profile.status !== "approved") return null;
  return (
    <Link
      href="/admin"
      className="keep-colors inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-white ring-1 ring-white/15 transition hover:bg-slate-700"
    >
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className="h-3 w-3">
        <path
          fillRule="evenodd"
          d="M10 1.5 3 4.2v5.1c0 4.3 2.9 8.1 7 9.2 4.1-1.1 7-4.9 7-9.2V4.2L10 1.5Zm3.2 6.3a.8.8 0 0 0-1.2-1l-2.8 3.4-1.4-1.4a.8.8 0 1 0-1.1 1.1l2 2a.8.8 0 0 0 1.2-.1l3.3-4Z"
          clipRule="evenodd"
        />
      </svg>
      {label}
    </Link>
  );
}

/** Signs members out after a while without activity (see session-policy.ts). */
async function SignedInTimeout() {
  const session = await getSession();
  return session ? <IdleTimeout area="member" /> : null;
}

/** Account links: inline on wider screens, rows in the small-screen menu (`compact`). */
async function UserNav({ nav, compact = false }: { nav: Messages["common"]["nav"]; compact?: boolean }) {
  const session = await getSession();

  if (session) {
    return (
      <>
        <Link href="/account" className={compact ? row : link}>
          {session.profile.full_name || nav.myAccount}
        </Link>
        <form action={logout}>
          <button className={compact ? `${row} w-full text-left` : "text-stone-500 hover:text-stone-900"}>{nav.logOut}</button>
        </form>
      </>
    );
  }

  return (
    <>
      <Link href="/login" className={compact ? row : link}>
        {nav.logIn}
      </Link>
      <Link
        href="/signup"
        className={`rounded-full bg-emerald-700 font-medium text-white shadow-sm hover:bg-emerald-800 ${compact ? "mt-1 block px-3 py-2 text-center text-sm" : "px-4 py-1.5"}`}
      >
        {nav.join}
      </Link>
    </>
  );
}
