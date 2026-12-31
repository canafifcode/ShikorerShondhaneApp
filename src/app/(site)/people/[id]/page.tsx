import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { z } from "zod";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/storage";
import { buildFamily, profileOf, type TreeLink, type TreePerson } from "@/lib/tree/family";
import { ApprovalNotice } from "@/components/approval-notice";
import { ProfileView } from "@/components/tree/profile-view";
import { getI18n } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "Profile" };

const PERSON_COLUMNS =
  "id, full_name, full_name_bn, nickname, gender, birth_date, death_date, is_deceased, bio, branch_id, photo_path";

export default async function PersonProfilePage({ params }: PageProps<"/people/[id]">) {
  const { t } = await getI18n();
  return (
    <div className="space-y-4">
      <Link href="/tree" className="text-sm text-stone-500 hover:text-stone-900">
        {t.tree.profile.back}
      </Link>
      <Suspense
        fallback={
          // The profile's header card: photo and name.
          <div className="mx-auto flex max-w-3xl flex-col items-center gap-6 rounded-2xl border border-stone-200 bg-white p-7 shadow-sm sm:flex-row sm:p-9">
            <div className="h-36 w-36 shrink-0 animate-pulse rounded-full bg-stone-100" />
            <div className="w-full space-y-3">
              <div className="mx-auto h-10 w-64 max-w-full animate-pulse rounded bg-stone-100 sm:mx-0" />
              <div className="mx-auto h-5 w-40 animate-pulse rounded bg-stone-100 sm:mx-0" />
              <div className="mx-auto h-9 w-72 max-w-full animate-pulse rounded-full bg-stone-100 sm:mx-0" />
            </div>
          </div>
        }
      >
        <ProfileContent params={params} />
      </Suspense>
    </div>
  );
}

async function ProfileContent({ params }: Pick<PageProps<"/people/[id]">, "params">) {
  const [{ id }, { profile: me }, i18n] = await Promise.all([params, requireUser("/tree"), getI18n()]);
  if (me.status !== "approved") return <ApprovalNotice status={me.status} />;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createClient();

  // Their own links (parents, spouses, children), then their parents' other children (siblings).
  const { data: own } = await supabase
    .from("relationships")
    .select("person_a, person_b, type")
    .or(`person_a.eq.${id},person_b.eq.${id}`)
    .returns<TreeLink[]>();
  const parentIds = (own ?? []).filter((l) => l.type === "parent_of" && l.person_b === id).map((l) => l.person_a);
  const { data: siblingLinks } = parentIds.length
    ? await supabase
        .from("relationships")
        .select("person_a, person_b, type")
        .eq("type", "parent_of")
        .in("person_a", parentIds)
        .returns<TreeLink[]>()
    : { data: [] as TreeLink[] };

  const links = [...(own ?? []), ...(siblingLinks ?? [])];
  const ids = [...new Set([id, ...links.flatMap((l) => [l.person_a, l.person_b])])];

  const { data: rows } = await supabase
    .from("persons")
    .select(PERSON_COLUMNS)
    .in("id", ids)
    .returns<(TreePerson & { photo_path: string | null })[]>();
  if (!rows?.some((r) => r.id === id)) notFound();

  const [urls, { data: branch }] = await Promise.all([
    signedUrls(supabase, rows.map((r) => r.photo_path)),
    supabase.from("branches").select("name").eq("id", rows.find((r) => r.id === id)!.branch_id ?? "").maybeSingle(),
  ]);
  const people: TreePerson[] = rows.map(({ photo_path, ...p }) => ({
    ...p,
    photo_url: photo_path ? (urls.get(photo_path) ?? null) : null,
  }));

  const profile = profileOf(buildFamily(people, links), id)!;
  return (
    <ProfileView
      profile={profile}
      branchName={branch?.name ?? null}
      profileHref={(x) => `/people/${x}`}
      treeHref={`/tree?person=${id}`}
      suggestHref={`/people/${id}/suggest`}
      i18n={i18n}
    />
  );
}
