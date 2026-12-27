import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { z } from "zod";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/storage";
import type { PersonValues } from "@/lib/suggestions";
import { ApprovalNotice } from "@/components/approval-notice";
import { SuggestForms } from "@/components/suggest-forms";
import { getI18n } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "Suggest a change" };

export default function SuggestPage({ params }: PageProps<"/people/[id]/suggest">) {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-stone-100" />}>
        <SuggestContent params={params} />
      </Suspense>
    </div>
  );
}

async function SuggestContent({ params }: Pick<PageProps<"/people/[id]/suggest">, "params">) {
  const [{ id }, { t }] = await Promise.all([params, getI18n()]);
  const { user, profile } = await requireUser(`/people/${id}/suggest`);
  if (profile.status !== "approved") return <ApprovalNotice status={profile.status} />;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const [{ data: person }, { data: rels }] = await Promise.all([
    supabase
      .from("persons")
      .select("full_name, full_name_bn, nickname, gender, birth_date, death_date, is_deceased, bio, photo_path")
      .eq("id", id)
      .maybeSingle<PersonValues & { photo_path: string | null }>(),
    supabase
      .from("relationships")
      .select("person_a, person_b, type")
      .or(`person_a.eq.${id},person_b.eq.${id}`)
      .returns<{ person_a: string; person_b: string; type: string }[]>(),
  ]);
  if (!person) notFound();

  const parentIds = (rels ?? []).filter((r) => r.type === "parent_of" && r.person_b === id).map((r) => r.person_a);
  const spouseIds = (rels ?? []).filter((r) => r.type === "spouse_of").map((r) => (r.person_a === id ? r.person_b : r.person_a));
  const [{ data: relatives }, urls] = await Promise.all([
    parentIds.length + spouseIds.length
      ? supabase
          .from("persons")
          .select("id, full_name, gender")
          .in("id", [...parentIds, ...spouseIds])
          .returns<{ id: string; full_name: string; gender: string | null }[]>()
      : Promise.resolve({ data: [] as { id: string; full_name: string; gender: string | null }[] }),
    signedUrls(supabase, [person.photo_path]),
  ]);
  const pick = (ids: string[]) => (relatives ?? []).filter((r) => ids.includes(r.id));
  const { photo_path, ...values } = person;

  return (
    <>
      <Link href={`/people/${id}`} className="text-sm text-stone-500 hover:text-stone-900">
        ← {person.full_name}
      </Link>
      <div>
        <h1 className="text-2xl font-semibold">{t.suggest.title(person.full_name)}</h1>
        <p className="mt-1 text-sm text-stone-600">{t.suggest.intro}</p>
      </div>
      <SuggestForms
        userId={user.id}
        personId={id}
        person={values}
        photoUrl={photo_path ? (urls.get(photo_path) ?? null) : null}
        parents={pick(parentIds)}
        spouses={pick(spouseIds)}
        profileHref={`/people/${id}`}
      />
    </>
  );
}
