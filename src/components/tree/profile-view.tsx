import Link from "next/link";
import type { Profile, TreePerson } from "@/lib/tree/family";
import type { Gender } from "@/lib/types";
import { Avatar } from "./avatar";
import { age, lifeYears, names } from "./person-format";
import type { Format, Lang, Messages } from "@/lib/i18n";

type I18n = { t: Messages; fmt: Format; lang: Lang };

/** male / female / other, for picking the right word. */
const g = (gender: Gender | null) => gender ?? "other";

/** A person's profile: photo, details, and their close family, each linking to their own profile. */
export function ProfileView({
  profile,
  branchName,
  profileHref,
  treeHref,
  suggestHref,
  i18n,
}: {
  profile: Profile;
  branchName: string | null;
  /** Where a relative's name links to. */
  profileHref: (id: string) => string;
  /** "Show on family tree" link. */
  treeHref: string;
  /** "Suggest a change" link, for members who can send suggestions. */
  suggestHref?: string;
  /** The reader's language (see getI18n). */
  i18n: I18n;
}) {
  const { t, fmt, lang } = i18n;
  const pr = t.tree.profile;
  const d = t.tree.details;
  const { person, father, mother, otherParents, families, siblings } = profile;
  const name = names(person, lang);
  const born = fmt.date(person.birth_date);
  const died = fmt.date(person.death_date);
  const years = age(person);
  const hasParents = father || mother || otherParents.length > 0;
  const married = families.some((f) => f.spouse);

  return (
    <article className="mx-auto max-w-3xl space-y-6">
      <header className="flex flex-col items-center gap-5 rounded-xl border border-stone-200 bg-white p-6 text-center sm:flex-row sm:text-left">
        <Avatar person={person} className="h-32 w-32 text-3xl" />
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl font-semibold text-stone-900">{name.main}</h1>
          {name.other && (
            <p className="mt-1 text-xl text-stone-700">{name.other}</p>
          )}
          {person.nickname && (
            <p className="mt-1 text-stone-500">{pr.knownAs(person.nickname)}</p>
          )}
          <p className="mt-2 text-stone-600">
            {lifeYears(person, t.tree.years)}
            {person.is_deceased && (
              <span className="ml-2 rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-600">
                {t.tree.years.deceased}
              </span>
            )}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2 sm:justify-start">
            <Link
              href={treeHref}
              className="inline-block rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
            >
              {pr.showOnTree}
            </Link>
            {suggestHref && (
              <Link
                href={suggestHref}
                className="inline-block rounded-md border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
              >
                {pr.suggest}
              </Link>
            )}
          </div>
        </div>
      </header>

      <section className="grid gap-6 md:grid-cols-5">
        <div className="space-y-4 rounded-xl border border-stone-200 bg-white p-5 md:col-span-2">
          <h2 className="font-semibold text-stone-900">{pr.details}</h2>
          <dl className="space-y-2 text-sm">
            <Detail label={d.born} value={born ?? d.notRecorded} />
            {(died || person.is_deceased) && (
              <Detail label={d.died} value={died ?? d.dateUnknown} />
            )}
            {years !== null && (
              <Detail
                label={person.is_deceased ? d.ageAtDeath : d.age}
                value={d.years(years)}
              />
            )}
            {person.gender && (
              <Detail label={d.gender} value={d.genders[g(person.gender)]} />
            )}
            <Detail label={d.branch} value={branchName ?? "—"} />
          </dl>
        </div>

        <div className="rounded-xl border border-stone-200 bg-white p-5 md:col-span-3">
          <h2 className="mb-2 font-semibold text-stone-900">{pr.about}</h2>
          <p className="whitespace-pre-line text-sm leading-relaxed text-stone-700">
            {person.bio ?? pr.noBio}
          </p>
        </div>
      </section>

      <section className="space-y-5 rounded-xl border border-stone-200 bg-white p-5">
        <h2 className="font-semibold text-stone-900">{pr.family}</h2>

        <Group title={pr.parents}>
          {hasParents ? (
            <>
              {father && (
                <Relative
                  person={father}
                  label={pr.father}
                  href={profileHref(father.id)}
                  i18n={i18n}
                />
              )}
              {mother && (
                <Relative
                  person={mother}
                  label={pr.mother}
                  href={profileHref(mother.id)}
                  i18n={i18n}
                />
              )}
              {otherParents.map((p) => (
                <Relative
                  key={p.id}
                  person={p}
                  label={pr.parent}
                  href={profileHref(p.id)}
                  i18n={i18n}
                />
              ))}
            </>
          ) : (
            <Empty>{pr.noParents}</Empty>
          )}
        </Group>

        {families.length === 0 ? (
          <Group title={pr.spouseAndChildren[g(person.gender)]}>
            <Empty>
              {person.is_deceased ? pr.noSpouseDeceased : pr.notMarried}
            </Empty>
          </Group>
        ) : (
          families.map((fam, i) => (
            <div key={fam.spouse?.id ?? `other-${i}`} className="space-y-3">
              {fam.spouse ? (
                <Group title={pr.marriedTo}>
                  <Relative
                    person={fam.spouse}
                    label={pr.spouseWord[g(fam.spouse.gender)]}
                    href={profileHref(fam.spouse.id)}
                    i18n={i18n}
                  />
                </Group>
              ) : null}
              <Group
                title={
                  fam.spouse
                    ? pr.childrenWith(names(fam.spouse, lang).main)
                    : married
                      ? pr.otherChildren
                      : pr.children
                }
                indent={Boolean(fam.spouse)}
              >
                {fam.children.length ? (
                  fam.children.map((c) => (
                    <Relative
                      key={c.id}
                      person={c}
                      label={pr.childWord[g(c.gender)]}
                      href={profileHref(c.id)}
                      i18n={i18n}
                    />
                  ))
                ) : (
                  <Empty>{pr.noChildren}</Empty>
                )}
              </Group>
            </div>
          ))
        )}

        {siblings.length > 0 && (
          <Group title={pr.siblings}>
            {siblings.map(({ person: s, half }) => (
              <Relative
                key={s.id}
                person={s}
                label={
                  (half ? pr.halfSiblingWord : pr.siblingWord)[g(s.gender)]
                }
                href={profileHref(s.id)}
                i18n={i18n}
              />
            ))}
          </Group>
        )}
      </section>
    </article>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-stone-500">{label}</dt>
      <dd className="text-right font-medium text-stone-900">{value}</dd>
    </div>
  );
}

function Group({
  title,
  indent = false,
  children,
}: {
  title: string;
  indent?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={indent ? "border-l-2 border-rose-200 pl-4" : ""}>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">
        {title}
      </h3>
      <div className="grid gap-2 sm:grid-cols-2">{children}</div>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-stone-500 sm:col-span-2">{children}</p>;
}

function Relative({
  person,
  label,
  href,
  i18n,
}: {
  person: TreePerson;
  label: string;
  href: string;
  i18n: I18n;
}) {
  const name = names(person, i18n.lang);
  return (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-lg border border-stone-200 p-3 hover:border-emerald-600 hover:bg-emerald-50/40"
    >
      <Avatar person={person} className="h-12 w-12 text-sm" />
      <span className="min-w-0">
        <span className="block text-xs font-medium uppercase tracking-wide text-emerald-800">
          {label}
        </span>
        <span className="block truncate font-medium text-stone-900">
          {name.main}
        </span>
        <span className="block truncate text-xs text-stone-500">
          {[name.other, lifeYears(person, i18n.t.tree.years)]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
    </Link>
  );
}
