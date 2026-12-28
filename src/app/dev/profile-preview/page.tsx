import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import type { Metadata } from "next";
import { buildFamily, profileOf } from "@/lib/tree/family";
import { demo, demoLinks, demoPeople } from "@/lib/tree/demo-fixture";
import { ProfileView } from "@/components/tree/profile-view";
import { getI18n } from "@/lib/i18n/server";

export const metadata: Metadata = {
  title: "Profile preview (dev)",
  robots: { index: false },
};

// A demo family member's profile, with no database or login. Development only.
// ?id=<person id> (what the tree preview links to) or ?person=<demo key>, e.g. ?person=abdul_jalil
export default function ProfilePreviewPage({
  searchParams,
}: PageProps<"/dev/profile-preview">) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className="site min-h-screen bg-stone-50">
      <p className="bg-amber-100 px-4 py-2 text-sm text-amber-900">
        Development preview of a demo profile. Real profiles are at
        /people/&lt;id&gt;.
      </p>
      <div className="px-4 py-8">
        <Suspense fallback={null}>
          <Preview searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function Preview({
  searchParams,
}: Pick<PageProps<"/dev/profile-preview">, "searchParams">) {
  await connection(); // the profile shows an age, which depends on today's date
  const [sp, i18n] = await Promise.all([searchParams, getI18n()]);
  const id =
    typeof sp.id === "string"
      ? sp.id
      : typeof sp.person === "string"
        ? demo.personId(sp.person)
        : demo.personId("abdul_jalil");

  const profile = profileOf(buildFamily(demoPeople, demoLinks), id);
  if (!profile) notFound();
  const branch = demo.data.branches.find(
    (b) => demo.branchId(b.key) === profile.person.branch_id,
  );

  return (
    <ProfileView
      profile={profile}
      branchName={branch?.name ?? null}
      profileHref={(x) => `/dev/profile-preview?id=${x}`}
      suggestHref={`/dev/suggest-preview?id=${id}`}
      treeHref={`/dev/tree-preview?person=${Object.values(demo.data.persons).find((p) => demo.personId(p.key) === id)?.key ?? ""}`}
      i18n={i18n}
    />
  );
}
