"use client";

import { createContext, useContext, useMemo, useTransition } from "react";
import { useRouter } from "next/navigation";
import { formatter, LANG_COOKIE, type Lang } from "@/lib/i18n/core";
import { messagesFor } from "@/lib/i18n";

const LangContext = createContext<Lang>("en");

/** Shares the reader's language with client components (set from the server in the site layout). */
export function I18nProvider({
  lang,
  children,
}: {
  lang: Lang;
  children: React.ReactNode;
}) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

/** Wording, dates and numbers for client components. English outside the site (e.g. the admin panel). */
export function useI18n() {
  const lang = useContext(LangContext);
  return useMemo(
    () => ({ lang, t: messagesFor(lang), fmt: formatter(lang) }),
    [lang],
  );
}

/** English ⇄ বাংলা. Remembers the choice for a year and re-renders the page in the new language. */
export function LanguageSwitch({ className = "" }: { className?: string }) {
  const { lang, t } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  const next: Lang = lang === "bn" ? "en" : "bn";

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
        document.documentElement.lang = next;
        start(() => router.refresh());
      }}
      lang={next}
      title={t.common.switchLanguage}
      aria-label={t.common.switchLanguage}
      className={`rounded-md border border-stone-300 px-2.5 py-1 text-sm font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-60 ${className}`}
    >
      {next === "bn" ? "বাংলা" : "English"}
    </button>
  );
}
