import type { TreePerson } from "@/lib/tree/family";
import { messagesFor, type Lang, type Messages } from "@/lib/i18n";

/** "Abdul Karim" → "AK"; skips honorifics like "Haji" and "Md." */
export function initials(name: string) {
  const skip = new Set(["haji", "hajji", "md", "md.", "mohd", "mr", "mrs", "dr", "dr."]);
  const words = name.split(/\s+/).filter((w) => w && !skip.has(w.toLowerCase()));
  return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] ?? "?").slice(0, 2)).toUpperCase();
}

/** "1920 – 1995", "b. 1998", "d. 1981", or "" when nothing is known (in the reader's language). */
export function lifeYears(
  p: Pick<TreePerson, "birth_date" | "death_date" | "is_deceased">,
  m: Messages["tree"]["years"] = messagesFor("en").tree.years,
) {
  const born = p.birth_date?.slice(0, 4);
  const died = p.death_date?.slice(0, 4);
  if (born && died) return m.span(born, died);
  if (born) return p.is_deceased ? m.span(born, "?") : m.born(born);
  if (died) return m.died(died);
  return p.is_deceased ? m.deceased : "";
}

/** The name to show first, and the other one: Bangla first for Bangla readers, when there is one. */
export function names(p: Pick<TreePerson, "full_name" | "full_name_bn">, lang: Lang) {
  return lang === "bn" && p.full_name_bn
    ? { main: p.full_name_bn, other: p.full_name }
    : { main: p.full_name, other: p.full_name_bn };
}

/** Age today, or age at death. */
export function age(p: Pick<TreePerson, "birth_date" | "death_date">, today = new Date()) {
  if (!p.birth_date) return null;
  const end = p.death_date ? new Date(p.death_date) : today;
  const start = new Date(p.birth_date);
  let years = end.getUTCFullYear() - start.getUTCFullYear();
  const beforeBirthday =
    end.getUTCMonth() < start.getUTCMonth() ||
    (end.getUTCMonth() === start.getUTCMonth() && end.getUTCDate() < start.getUTCDate());
  if (beforeBirthday) years--;
  return years;
}
