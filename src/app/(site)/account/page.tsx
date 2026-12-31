import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { ApprovalNotice } from "@/components/approval-notice";
import { PlaceInTree } from "@/components/place-in-tree";
import { PhoneForm } from "@/components/phone-form";
import { OwnPhotoEditor } from "@/components/profile-photo";
import { signedUrls } from "@/lib/storage";
import { createClient } from "@/lib/supabase/server";
import type { JoinMatch, JoinRequest, Profile } from "@/lib/types";
import { summarize, type Suggestion } from "@/lib/suggestions";
import { withdrawSuggestion } from "../people/[id]/suggest/actions";
import { getI18n } from "@/lib/i18n/server";
import type { Format, Messages } from "@/lib/i18n";

export const metadata: Metadata = { title: "My account" };

export default async function AccountPage() {
  const { t } = await getI18n();
  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <h1 className="text-3xl sm:text-4xl">{t.account.title}</h1>
      <Suspense fallback={<div className="h-48 animate-pulse rounded-2xl bg-stone-100" />}>
        <AccountDetails />
      </Suspense>
    </div>
  );
}

async function AccountDetails() {
  const [{ user, profile }, { t, fmt }] = await Promise.all([requireUser("/account"), getI18n()]);
  const a = t.account;

  return (
    <div className="handoff space-y-8">
      <ApprovalNotice status={profile.status} />
      <dl className="divide-y divide-stone-100 rounded-2xl border border-stone-200 bg-white shadow-sm">
        <Row label={a.name} value={profile.full_name || "—"} />
        <Row label={a.email} value={user.email ?? "—"} />
        <PhoneForm key={profile.phone ?? "none"} phone={profile.phone} />
        <Row label={a.status} value={a.statuses[profile.status]} />
        <Row label={a.linked} value={profile.person_id ? a.yes : a.notYet} />
      </dl>
      {profile.status === "pending" && <JoinRequestDetails userId={user.id} t={t} fmt={fmt} />}
      {profile.status === "approved" && <MyPhoto profile={profile} t={t} />}
      {profile.status === "approved" && <MySuggestions userId={user.id} t={t} />}
    </div>
  );
}

/** An approved member's own photo: on their tree entry if linked, otherwise kept on the account until they are. */
async function MyPhoto({ profile, t }: { profile: Profile; t: Messages }) {
  const supabase = await createClient();
  let path = profile.photo_path;
  if (profile.person_id) {
    const { data } = await supabase
      .from("persons")
      .select("photo_path")
      .eq("id", profile.person_id)
      .maybeSingle<{ photo_path: string | null }>();
    path = data?.photo_path ?? null;
  }
  const url = path ? ((await signedUrls(supabase, [path])).get(path) ?? null) : null;
  const p = t.account.photo;

  return (
    <section className="space-y-4 rounded-2xl border border-stone-200 bg-white shadow-sm p-6">
      <div>
        <h2 className="text-2xl text-stone-900">{p.title}</h2>
        <p className="mt-1 text-sm text-stone-600">{profile.person_id ? p.linkedIntro : p.unlinkedIntro}</p>
      </div>
      <OwnPhotoEditor key={path ?? "none"} userId={profile.id} currentUrl={url} folder="profile" />
    </section>
  );
}

/** What they sent at sign-up, and the chance to point at themselves and their parents in the tree. */
async function JoinRequestDetails({ userId, t, fmt }: { userId: string; t: Messages; fmt: Format }) {
  const pl = t.account.place;
  const sent = t.account.sent;
  const supabase = await createClient();
  const { data: request } = await supabase
    .from("join_requests")
    .select("*")
    .eq("profile_id", userId)
    .maybeSingle<JoinRequest>();
  if (!request) return null;

  const photoUrl = request.photo_path ? ((await signedUrls(supabase, [request.photo_path])).get(request.photo_path) ?? null) : null;
  const ids = [request.self_person_id, request.father_person_id, request.mother_person_id].filter((x) => x !== null);
  const { data: chosen } = ids.length ? await supabase.rpc("join_find_people", { ids }) : { data: [] };
  const byId = new Map(((chosen ?? []) as JoinMatch[]).map((m) => [m.id, m]));
  const pick = (id: string | null) => (id ? (byId.get(id) ?? null) : null);
  const spouseWord = sent.spouse[request.gender === "female" ? "female" : request.gender === "male" ? "male" : "other"];
  // " (passed away 1981)" after a relative's name, if they said so at sign-up.
  const passedAwayNote = (key: string) => {
    if (!(key in request.passed_away)) return "";
    const date = request.passed_away[key];
    return sent.passedAway(date ? Number(date.slice(0, 4)) : null);
  };

  return (
    <>
      <section className="space-y-4 rounded-2xl border border-stone-200 bg-white shadow-sm p-6">
        <div>
          <h2 className="text-2xl text-stone-900">{t.account.photo.title}</h2>
          <p className="mt-1 text-sm text-stone-600">{t.account.photo.intro}</p>
        </div>
        <OwnPhotoEditor key={request.photo_path ?? "none"} userId={userId} currentUrl={photoUrl} folder="join" />
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-2xl text-stone-900">{pl.title}</h2>
          <p className="mt-1 text-sm text-stone-600">{pl.intro}</p>
        </div>
        <PlaceInTree
          slots={[
            {
              slot: "father",
              title: pl.father(request.father_name),
              name: request.father_name,
              chosen: pick(request.father_person_id),
              hint: pl.notChosen,
            },
            {
              slot: "mother",
              title: pl.mother(request.mother_name),
              name: request.mother_name,
              chosen: pick(request.mother_person_id),
              hint: pl.notChosen,
            },
            {
              slot: "self",
              title: pl.self,
              name: request.full_name,
              chosen: pick(request.self_person_id),
              hint: pl.selfHint,
            },
          ]}
        />
      </section>

      <section>
        <h2 className="mb-3 text-2xl text-stone-900">{sent.title}</h2>
        <dl className="divide-y divide-stone-100 rounded-2xl border border-stone-200 bg-white shadow-sm">
          <Row label={sent.name} value={[request.full_name, request.full_name_bn].filter(Boolean).join(" · ")} />
          <Row label={sent.gender} value={request.gender === "female" || request.gender === "male" ? t.common.gender[request.gender] : "—"} />
          <Row label={sent.birthDate} value={fmt.date(request.birth_date) ?? "—"} />
          <Row label={sent.father} value={request.father_name ? request.father_name + passedAwayNote("father") : "—"} />
          <Row label={sent.mother} value={request.mother_name ? request.mother_name + passedAwayNote("mother") : "—"} />
          <Row label={spouseWord} value={request.spouse_names.map((n, i) => n + passedAwayNote(`spouse_${i}`)).join(", ") || "—"} />
          <Row
            label={sent.children}
            value={
              request.children
                .map((c, i) => c.name + (c.gender ? ` (${c.gender === "male" ? sent.son : sent.daughter})` : "") + passedAwayNote(`child_${i}`))
                .join(", ") || "—"
            }
          />
          {request.bio && (
            <div className="px-5 py-3.5 text-sm">
              <dt className="text-stone-500">{sent.about}</dt>
              <dd className="mt-1 whitespace-pre-line">{request.bio}</dd>
            </div>
          )}
        </dl>
        <p className="mt-2 text-xs text-stone-500">{sent.wrong}</p>
      </section>
    </>
  );
}

const STATUS_STYLE = {
  pending: "bg-amber-100 text-amber-900",
  approved: "bg-emerald-100 text-emerald-900",
  rejected: "bg-stone-200 text-stone-700",
} as const;

/** Suggestions this member has sent, and what happened to them. */
async function MySuggestions({ userId, t }: { userId: string; t: Messages }) {
  const m = t.account.suggestions;
  const supabase = await createClient();
  const { data } = await supabase
    .from("suggestions")
    .select("id, kind, changes, photo_path, status, admin_note, created_at, person:persons(id, full_name)")
    .eq("author_id", userId)
    .order("created_at", { ascending: false })
    .limit(30)
    .returns<(Pick<Suggestion, "id" | "kind" | "changes" | "photo_path" | "status" | "admin_note" | "created_at"> & {
      person: { id: string; full_name: string } | null;
    })[]>();
  if (!data?.length) {
    return (
      <p className="text-sm text-stone-600">
        {m.none} <span className="font-medium">{m.noneAction}</span>.
      </p>
    );
  }

  return (
    <section>
      <h2 className="mb-3 text-2xl text-stone-900">{m.title}</h2>
      <ul className="divide-y divide-stone-100 rounded-2xl border border-stone-200 bg-white shadow-sm">
        {data.map((s) => (
          <li key={s.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4 text-sm">
            <div className="min-w-0">
              <p className="font-medium">
                {s.person ? (
                  <Link href={`/people/${s.person.id}`} className="hover:underline">
                    {s.person.full_name}
                  </Link>
                ) : (
                  m.gone
                )}
              </p>
              <p className="text-stone-600">{summarize(s, t.suggest)}</p>
              {s.admin_note && <p className="mt-1 text-xs text-stone-500">{m.admin(s.admin_note)}</p>}
            </div>
            <div className="flex items-center gap-3">
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[s.status]}`}>{m.status[s.status]}</span>
              {s.status === "pending" && (
                <form action={withdrawSuggestion}>
                  <input type="hidden" name="id" value={s.id} />
                  <button className="text-xs text-stone-500 hover:text-stone-900 hover:underline">{m.withdraw}</button>
                </form>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 px-5 py-3.5 text-sm">
      <dt className="text-stone-500">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}
