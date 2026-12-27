import { cache } from "react";
import { cookies, headers } from "next/headers";
import { formatter, isLang, LANG_COOKIE, type Lang } from "./core";
import { messagesFor } from "./index";

/** The reader's language: their choice from the switch, else Bangla if their browser asks for it first. */
export const getLang = cache(async (): Promise<Lang> => {
  const chosen = (await cookies()).get(LANG_COOKIE)?.value;
  if (isLang(chosen)) return chosen;
  const accept = (await headers()).get("accept-language") ?? "";
  return /^\s*bn\b/i.test(accept) ? "bn" : "en";
});

/** Wording, dates and numbers for server components and server actions. */
export async function getI18n() {
  const lang = await getLang();
  return { lang, t: messagesFor(lang), fmt: formatter(lang) };
}
