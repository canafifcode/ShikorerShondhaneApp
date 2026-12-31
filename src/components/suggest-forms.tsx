"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { MEDIA_BUCKET } from "@/lib/storage";
import type { FormState } from "@/lib/forms";
import { RELATIONS, type PersonValues, type Relation } from "@/lib/suggestions";
import { useI18n } from "@/components/i18n";
import { Busy } from "@/components/motion";
import { PHOTO_SIZES, shrinkPhoto } from "@/lib/shrink-photo";
import {
  suggestEdit,
  suggestRelative,
} from "@/app/(site)/people/[id]/suggest/actions";

type Brief = { id: string; full_name: string; gender: string | null };

type Props = {
  userId: string;
  personId: string;
  person: PersonValues;
  photoUrl: string | null;
  parents: Brief[];
  spouses: Brief[];
  profileHref: string;
};

const input =
  "block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm focus:border-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-200";

/** Two ways to help: correct this person's details, or add a relative who's missing. */
export function SuggestForms(props: Props) {
  const { t } = useI18n();
  const [tab, setTab] = useState<"edit" | "relative">("edit");
  // A fresh form (and fresh action state) after each suggestion sent.
  const [round, setRound] = useState(0);
  const again = () => setRound((r) => r + 1);
  return (
    <div className="space-y-5">
      <div
        role="tablist"
        className="flex gap-1 rounded-lg bg-stone-100 p-1 text-sm font-medium"
      >
        {(
          [
            ["edit", t.suggest.tabs.edit],
            ["relative", t.suggest.tabs.relative],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`flex-1 rounded-md px-3 py-2 ${tab === key ? "bg-white text-stone-900 shadow-sm" : "text-stone-600 hover:text-stone-900"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "edit" ? (
        <EditForm key={`e${round}`} {...props} again={again} />
      ) : (
        <RelativeForm key={`r${round}`} {...props} again={again} />
      )}
    </div>
  );
}

function EditForm({
  userId,
  personId,
  person,
  photoUrl,
  profileHref,
  again,
}: Props & { again: () => void }) {
  const [state, action, pending] = useActionState(suggestEdit, {});
  const { t } = useI18n();
  if (state.message)
    return (
      <Sent message={state.message} profileHref={profileHref} again={again} />
    );

  return (
    <form
      action={action}
      className="space-y-5 rounded-xl border border-stone-200 bg-white p-5"
    >
      <input type="hidden" name="person_id" value={personId} />
      <p className="text-sm text-stone-600">{t.suggest.editIntro}</p>
      <PersonInputs values={person} showGender />
      <PhotoPicker
        userId={userId}
        currentUrl={photoUrl}
        label={t.suggest.suggestPhoto}
      />
      <NoteInput />
      <Submit pending={pending} error={state.error} />
    </form>
  );
}

function RelativeForm({
  userId,
  personId,
  person,
  parents,
  spouses,
  profileHref,
  again,
}: Props & { again: () => void }) {
  const hasFather = parents.some((p) => p.gender === "male");
  const hasMother = parents.some((p) => p.gender === "female");
  const [relation, setRelation] = useState<Relation>(
    !hasFather ? "father" : !hasMother ? "mother" : "child",
  );
  const [state, action, pending] = useActionState<FormState, FormData>(
    suggestRelative,
    {},
  );
  const { t } = useI18n();
  const m = t.suggest;
  if (state.message)
    return (
      <Sent message={state.message} profileHref={profileHref} again={again} />
    );

  // The full name: a first word is often a title ("Haji", "Md.").
  const first = person.full_name;
  const otherChoices =
    relation === "child"
      ? spouses
      : relation === "father" || relation === "mother" || relation === "sibling"
        ? parents
        : [];
  const otherLabel =
    relation === "child"
      ? m.otherParent
      : relation === "sibling"
        ? m.childOf
        : relation === "father"
          ? m.marriedToMother(first)
          : m.marriedToFather(first);

  return (
    <form
      action={action}
      className="space-y-5 rounded-xl border border-stone-200 bg-white p-5"
    >
      <input type="hidden" name="person_id" value={personId} />
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-stone-700">
          {m.whoLabel(person.full_name)}
        </span>
        <select
          name="relation"
          value={relation}
          onChange={(e) => setRelation(e.target.value as Relation)}
          className={input}
        >
          {RELATIONS.map((r) => (
            <option
              key={r}
              value={r}
              disabled={
                (r === "father" && hasFather) ||
                (r === "mother" && hasMother) ||
                (r === "sibling" && !parents.length)
              }
            >
              {m.relationOf(first, m.relations[r])}
              {r === "father" && hasFather ? m.alreadyInTree : ""}
              {r === "mother" && hasMother ? m.alreadyInTree : ""}
              {r === "sibling" && !parents.length ? m.addParentFirst : ""}
            </option>
          ))}
        </select>
      </label>

      <PersonInputs
        key={relation}
        values={null}
        showGender={relation !== "father" && relation !== "mother"}
      />

      {otherChoices.length > 0 && (
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-stone-700">
            {otherLabel}
          </span>
          <select
            key={relation}
            name="other_parent_id"
            defaultValue={
              (relation === "father"
                ? parents.find((p) => p.gender === "female")?.id
                : relation === "mother"
                  ? parents.find((p) => p.gender === "male")?.id
                  : otherChoices.length === 1
                    ? otherChoices[0].id
                    : "") ?? ""
            }
            className={input}
          >
            <option value="">
              {relation === "sibling" ? m.sameParents : m.notSure}
            </option>
            {otherChoices.map((p) => (
              <option key={p.id} value={p.id}>
                {relation === "sibling"
                  ? m.onlyParent(p.full_name)
                  : p.full_name}
              </option>
            ))}
          </select>
        </label>
      )}

      <PhotoPicker userId={userId} currentUrl={null} label={m.addPhoto} />
      <NoteInput />
      <Submit pending={pending} error={state.error} />
    </form>
  );
}

/** Name, dates, passed away and About. `values` fills them in for corrections. */
function PersonInputs({
  values,
  showGender,
}: {
  values: PersonValues | null;
  showGender: boolean;
}) {
  const [passed, setPassed] = useState(values?.is_deceased ?? false);
  const { t } = useI18n();
  const f = t.suggest.fields;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Text
        name="full_name"
        label={f.fullName}
        defaultValue={values?.full_name}
        required
      />
      <Text
        name="full_name_bn"
        label={f.nameBn}
        defaultValue={values?.full_name_bn}
      />
      <Text
        name="nickname"
        label={f.nickname}
        defaultValue={values?.nickname}
      />
      {showGender ? (
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-stone-700">
            {f.gender}
          </span>
          <select
            name="gender"
            defaultValue={values?.gender ?? ""}
            className={input}
          >
            <option value="">{f.genderNotSure}</option>
            <option value="male">{t.common.gender.male}</option>
            <option value="female">{t.common.gender.female}</option>
          </select>
        </label>
      ) : (
        <span />
      )}
      <Text
        name="birth_date"
        label={f.birthDate}
        type="date"
        defaultValue={values?.birth_date}
      />
      <div className="space-y-2">
        <input type="hidden" name="is_deceased_shown" value="1" />
        <label className="flex items-center gap-2 pt-7 text-sm text-stone-700">
          <input
            type="checkbox"
            name="is_deceased"
            checked={passed}
            onChange={(e) => setPassed(e.target.checked)}
            className="h-4 w-4 accent-stone-600"
          />
          {f.passedAway}
        </label>
      </div>
      <div className={passed ? "" : "hidden"}>
        <Text
          name="death_date"
          label={f.deathDate}
          type="date"
          defaultValue={values?.death_date}
        />
      </div>
      <div className="sm:col-span-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-stone-700">
            {f.about}
          </span>
          <textarea
            name="bio"
            rows={4}
            maxLength={4000}
            defaultValue={values?.bio ?? ""}
            placeholder={f.aboutPlaceholder}
            className={input}
          />
        </label>
      </div>
    </div>
  );
}

function Text({
  name,
  label,
  type = "text",
  defaultValue,
  required,
}: {
  name: string;
  label: string;
  type?: string;
  defaultValue?: string | null;
  required?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-stone-700">
        {label}
      </span>
      <input
        name={name}
        type={type}
        defaultValue={defaultValue ?? ""}
        required={required}
        className={input}
      />
    </label>
  );
}

function NoteInput() {
  const { t } = useI18n();
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-stone-700">
        {t.suggest.fields.note}
      </span>
      <textarea
        name="note"
        rows={2}
        maxLength={2000}
        placeholder={t.suggest.fields.notePlaceholder}
        className={input}
      />
    </label>
  );
}

const MAX_MB = 10;

/** Uploads straight from the browser to the member's own folder; the admins copy it into the tree if they approve. */
function PhotoPicker({
  userId,
  currentUrl,
  label,
}: {
  userId: string;
  currentUrl: string | null;
  label: string;
}) {
  const [path, setPath] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { t } = useI18n();
  const ph = t.suggest.photo;

  async function upload(original: File) {
    setError(null);
    if (!original.type.startsWith("image/")) return setError(ph.chooseImage);
    setBusy(true);
    const file = await shrinkPhoto(original, PHOTO_SIZES.profile);
    if (file.size > MAX_MB * 1024 * 1024) {
      setBusy(false);
      return setError(ph.tooBig(MAX_MB));
    }
    const ext =
      file.name
        .split(".")
        .pop()
        ?.toLowerCase()
        .replace(/[^a-z0-9]/g, "") || "jpg";
    const target = `${userId}/suggestions/${crypto.randomUUID()}.${ext}`;
    const { error: upErr } = await createClient()
      .storage.from(MEDIA_BUCKET)
      .upload(target, file, { contentType: file.type });
    setBusy(false);
    if (upErr) return setError(upErr.message);
    setPath(target);
    setPreview(URL.createObjectURL(file));
  }

  const shown = preview ?? currentUrl;
  return (
    <div className="flex items-center gap-4">
      <input type="hidden" name="photo_path" value={path} />
      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-full border border-stone-200 bg-stone-100">
        {shown && (
          // eslint-disable-next-line @next/next/no-img-element -- a local preview or a signed URL
          <img src={shown} alt="" className="h-full w-full object-cover" />
        )}
      </div>
      <div className="space-y-1 text-sm">
        <label className="inline-block cursor-pointer rounded-md border border-stone-300 px-3 py-1.5 font-medium text-stone-700 hover:bg-stone-50">
          {busy ? ph.uploading : preview ? ph.different : label}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={busy}
            onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
          />
        </label>
        {preview && <p className="text-xs text-emerald-700">{ph.ready}</p>}
        {error && (
          <p role="alert" className="text-xs text-red-700">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

function Submit({ pending, error }: { pending: boolean; error?: string }) {
  const { t } = useI18n();
  return (
    <div className="space-y-3">
      {error && (
        <p
          role="alert"
          className="rounded-md bg-red-50 p-3 text-sm text-red-800"
        >
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="relative overflow-hidden rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
      >
        <Busy pending={pending} busyText={t.suggest.sending}>
          {t.suggest.send}
        </Busy>
      </button>
    </div>
  );
}

function Sent({
  message,
  profileHref,
  again,
}: {
  message: string;
  profileHref: string;
  again: () => void;
}) {
  const { t } = useI18n();
  return (
    <div
      role="status"
      className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900"
    >
      <p>{message}</p>
      <div className="flex gap-4">
        <Link href={profileHref} className="font-medium underline">
          {t.suggest.backToProfile}
        </Link>
        <button type="button" onClick={again} className="font-medium underline">
          {t.suggest.again}
        </button>
      </div>
    </div>
  );
}
