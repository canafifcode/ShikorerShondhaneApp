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

const link = "text-stone-600 hover:text-stone-900";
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
      <header className="border-b border-stone-200 bg-white">
        <nav className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-3 sm:gap-6">
          <Link href="/" className="flex min-w-0 items-center gap-2 font-semibold text-emerald-800">
            <Logo size={44} preload className="shrink-0" />
            <span className="truncate">{t.common.siteName}</span>
          </Link>
          <div className="hidden items-center gap-6 text-sm sm:flex">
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
            <SignedInTimeout />
          </Suspense>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:py-10">{children}</main>
    </I18nProvider>
  );
}

/** Shown for a moment while the page starts streaming. */
function HeaderShell() {
  return (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex h-[69px] max-w-5xl items-center px-4">
        <Logo size={44} preload />
      </div>
    </header>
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
        className={`rounded-md bg-emerald-700 font-medium text-white hover:bg-emerald-800 ${compact ? "mt-1 block px-3 py-2 text-center text-sm" : "px-3 py-1.5"}`}
      >
        {nav.join}
      </Link>
    </>
  );
}
