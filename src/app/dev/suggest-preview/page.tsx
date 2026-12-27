import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { buildFamily } from "@/lib/tree/family";
import { demo, demoLinks, demoPeople } from "@/lib/tree/demo-fixture";
import { SuggestForms } from "@/components/suggest-forms";
import { I18nProvider } from "@/components/i18n";
import { getI18n } from "@/lib/i18n/server";

export const metadata: Metadata = {
  title: "Suggest preview (dev)",
  robots: { index: false },
};

// The "Suggest a change" forms for a demo person, with no database or login. Development only:
// sending won't work here (there's no signed-in member), but the forms can be seen and tried.
// ?id=<person id> or ?person=<demo key>
export default function SuggestPreviewPage({
  searchParams,
}: PageProps<"/dev/suggest-preview">) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className="min-h-screen bg-stone-50">
      <p className="bg-amber-100 px-4 py-2 text-sm text-amber-900">
        Development preview of the suggestion forms with demo data. Sending only
        works on real profiles.
      </p>
      <div className="mx-auto max-w-2xl space-y-4 px-4 py-8">
        <Suspense fallback={null}>
          <Preview searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function Preview({
  searchParams,
}: Pick<PageProps<"/dev/suggest-preview">, "searchParams">) {
  const [sp, { lang, t }] = await Promise.all([searchParams, getI18n()]);
  const id =
    typeof sp.id === "string"
      ? sp.id
      : demo.personId(typeof sp.person === "string" ? sp.person : "karim");
  const family = buildFamily(demoPeople, demoLinks);
  const p = family.people.get(id);
  if (!p) notFound();
  const brief = (ids: string[]) =>
    ids
      .map((x) => family.people.get(x)!)
      .map((r) => ({ id: r.id, full_name: r.full_name, gender: r.gender }));

  return (
    <I18nProvider lang={lang}>
      <h1 className="text-2xl font-semibold">
        {t.suggest.title(p.full_name)}
      </h1>
      <SuggestForms
        userId="00000000-0000-4000-8000-000000000000"
        personId={p.id}
        person={{
          full_name: p.full_name,
          full_name_bn: p.full_name_bn,
          nickname: p.nickname,
          gender: p.gender,
          birth_date: p.birth_date,
          death_date: p.death_date,
          is_deceased: p.is_deceased,
          bio: p.bio,
        }}
        photoUrl={null}
        parents={brief(family.parents.get(id) ?? [])}
        spouses={brief(family.spouses.get(id) ?? [])}
        profileHref={`/dev/profile-preview?id=${id}`}
      />
    </I18nProvider>
  );
}
