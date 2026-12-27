export const LANGS = ["en", "bn"] as const;
export type Lang = (typeof LANGS)[number];

/** Remembers the chosen language (not httpOnly: the switch sets it in the browser). */
export const LANG_COOKIE = "ss_lang";

export function isLang(value: unknown): value is Lang {
  return (
    typeof value === "string" && (LANGS as readonly string[]).includes(value)
  );
}

/** One area's wording in both languages; Bangla must have every English key, with the same shape. */
export function messages<T>(m: { en: T; bn: NoInfer<T> }) {
  return m;
}

const LOCALE: Record<Lang, string> = { en: "en-GB", bn: "bn-BD" };

/** Dates and numbers in the reader's language (Bangla months and digits for "bn"). */
export function formatter(lang: Lang) {
  const locale = LOCALE[lang];
  return {
    lang,
    locale,
    num: (n: number) => n.toLocaleString(locale),
    /** A number without thousands separators, e.g. a year. */
    plain: (n: number) => n.toLocaleString(locale, { useGrouping: false }),
    /** A calendar date (YYYY-MM-DD or ISO), shown as written, without time-zone shifts. */
    date(
      value: string | null | undefined,
      style: "long" | "medium" | "short" | "weekday" = "long",
    ) {
      if (!value) return null;
      const d = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
      if (Number.isNaN(d.getTime())) return null;
      const opts: Intl.DateTimeFormatOptions =
        style === "weekday"
          ? { weekday: "long", day: "numeric", month: "long", year: "numeric" }
          : style === "long"
            ? { day: "numeric", month: "long", year: "numeric" }
            : style === "medium"
              ? { day: "numeric", month: "short", year: "numeric" }
              : { day: "numeric", month: "numeric", year: "numeric" };
      return d.toLocaleDateString(locale, {
        ...opts,
        timeZone: value.length === 10 ? "UTC" : "Asia/Dhaka",
      });
    },
  };
}

export type Format = ReturnType<typeof formatter>;
