import type { Lang } from "./core";
import { auth } from "./messages/auth";
import { common } from "./messages/common";
import { events } from "./messages/events";
import { home } from "./messages/home";
import { tree } from "./messages/tree";
import { account } from "./messages/account";
import { suggest } from "./messages/suggest";

export {
  formatter,
  isLang,
  LANG_COOKIE,
  LANGS,
  type Format,
  type Lang,
} from "./core";

const AREAS = { common, auth, home, events, tree, account, suggest };

export type Messages = { [K in keyof typeof AREAS]: (typeof AREAS)[K]["en"] };

const built = new Map<Lang, Messages>();

/** Every area's wording in one language. */
export function messagesFor(lang: Lang): Messages {
  let m = built.get(lang);
  if (!m) {
    m = Object.fromEntries(
      Object.entries(AREAS).map(([k, v]) => [k, v[lang]]),
    ) as Messages;
    built.set(lang, m);
  }
  return m;
}
