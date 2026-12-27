import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/storage";
import { ApprovalNotice } from "@/components/approval-notice";
import { FamilyTree, type TreeBranch } from "@/components/tree/family-tree";
import type { TreeLink, TreePerson } from "@/lib/tree/family";
import { getI18n } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "Family tree" };

export default async function TreePage({ searchParams }: PageProps<"/tree">) {
  const { t } = await getI18n();
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">{t.tree.page.title}</h1>
        <p className="mt-1 text-sm text-stone-600">{t.tree.page.hint}</p>
      </div>
      <Suspense fallback={<div className="h-[70vh] animate-pulse rounded-xl bg-stone-100" />}>
        <TreeContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function TreeContent({ searchParams }: Pick<PageProps<"/tree">, "searchParams">) {
  const [{ profile }, sp, { t }] = await Promise.all([requireUser("/tree"), searchParams, getI18n()]);
  const param = (v: unknown) => (typeof v === "string" ? v : null);
  if (profile.status !== "approved") return <ApprovalNotice status={profile.status} />;

  const supabase = await createClient();
  const [{ data: people, error }, { data: links }, { data: branches }] = await Promise.all([
    supabase
      .from("persons")
      .select("id, full_name, full_name_bn, nickname, gender, birth_date, death_date, is_deceased, bio, branch_id, photo_path")
      .returns<(TreePerson & { photo_path: string | null })[]>(),
    supabase.from("relationships").select("person_a, person_b, type").returns<TreeLink[]>(),
    supabase.from("branches").select("id, name, root_person_id").order("name").returns<TreeBranch[]>(),
  ]);

  if (error) return <p className="text-sm text-red-700">{t.tree.page.loadError(error.message)}</p>;

  if (!people?.length) {
    return (
      <p className="rounded-xl border border-dashed border-stone-300 bg-white p-10 text-center text-stone-600">
        {t.tree.page.empty}
        {profile.role === "admin" && (
          <>
            {" "}
            <Link href="/admin/people" className="font-medium text-emerald-800 hover:underline">
              {t.tree.page.addInAdmin}
            </Link>
          </>
        )}
      </p>
    );
  }

  const urls = await signedUrls(supabase, people.map((p) => p.photo_path));
  const treePeople: TreePerson[] = people.map(({ photo_path, ...p }) => ({
    ...p,
    photo_url: photo_path ? (urls.get(photo_path) ?? null) : null,
  }));

  return (
    // Wider than the page column so big trees have room.
    <div className="relative left-1/2 h-[75vh] min-h-[520px] w-[calc(100vw-2rem)] max-w-[1600px] -translate-x-1/2 overflow-hidden rounded-xl border border-stone-200 bg-stone-50">
      <FamilyTree
        people={treePeople}
        links={links ?? []}
        branches={branches ?? []}
        initialPersonId={param(sp.person)}
        initialBranchId={param(sp.branch)}
      />
    </div>
  );
}
