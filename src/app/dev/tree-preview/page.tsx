import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { FamilyTree } from "@/components/tree/family-tree";
import { demo, demoLinks, demoPeople } from "@/lib/tree/demo-fixture";
import { I18nProvider } from "@/components/i18n";
import { getLang } from "@/lib/i18n/server";

export const metadata: Metadata = {
  title: "Tree preview (dev)",
  robots: { index: false },
};

// Draws the demo family straight from supabase/seed/demo-family.json, with no database or login,
// to check the tree viewer while developing. Not available in production.
// Optional: ?person=<demo key>&branch=<demo key>, e.g. ?person=arif&branch=jalil
export default function TreePreviewPage({
  searchParams,
}: PageProps<"/dev/tree-preview">) {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <div className="flex h-screen flex-col">
      <p className="bg-amber-100 px-4 py-2 text-sm text-amber-900">
        Development preview of the demo family. The real tree is at /tree.
      </p>
      <div className="flex-1">
        <Suspense fallback={null}>
          <Preview searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function Preview({
  searchParams,
}: Pick<PageProps<"/dev/tree-preview">, "searchParams">) {
  const [{ person, branch }, lang] = await Promise.all([
    searchParams,
    getLang(),
  ]);
  const keyOf = (v: unknown) => (typeof v === "string" ? v : null);
  const personKey = keyOf(person);
  const branchKey = keyOf(branch);

  const branches = demo.data.branches.map((b) => ({
    id: demo.branchId(b.key),
    name: b.name,
    root_person_id: demo.personId(b.root),
  }));

  return (
    <I18nProvider lang={lang}>
      <FamilyTree
        people={demoPeople}
        links={demoLinks}
        branches={branches}
        initialPersonId={personKey ? demo.personId(personKey) : null}
        initialBranchId={branchKey ? demo.branchId(branchKey) : null}
        profileBase="/dev/profile-preview?id="
      />
    </I18nProvider>
  );
}
