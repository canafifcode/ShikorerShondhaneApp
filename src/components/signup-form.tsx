"use client";

import { useActionState, useState } from "react";
import type { SignupState, SignupValues } from "@/app/(site)/login/actions";
import { useI18n } from "@/components/i18n";

type Action = (state: SignupState, formData: FormData) => Promise<SignupState>;

const input =
  "block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-stone-900 shadow-sm focus:border-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-200";

/** Sign-up: the account, then who you are and your close family, for the admins to place you in the tree. */
export function SignupForm({ action }: { action: Action }) {
  const [state, formAction, pending] = useActionState(action, {});
  const { t } = useI18n();

  if (state.message) {
    return (
      <p
        role="status"
        className="rounded-md bg-emerald-50 p-4 text-sm text-emerald-900"
      >
        {state.message}
      </p>
    );
  }

  return (
    // A new key after each try puts back what was typed (React clears a form after its action runs).
    <form
      key={JSON.stringify(state.values ?? {})}
      action={formAction}
      className="space-y-8"
    >
      <Fields values={state.values ?? {}} />

      {state.error && (
        <p
          role="alert"
          className="rounded-md bg-red-50 p-3 text-sm text-red-800"
        >
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-md bg-emerald-700 px-4 py-2.5 font-medium text-white hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-60"
      >
        {pending ? t.common.pleaseWait : t.auth.signup.submit}
      </button>
    </form>
  );
}

function Fields({ values }: { values: SignupValues }) {
  const one = (k: string) =>
    typeof values[k] === "string" ? (values[k] as string) : "";
  const many = (k: string) =>
    Array.isArray(values[k]) ? (values[k] as string[]) : [];

  const { t } = useI18n();
  const s = t.auth.signup;
  const [gender, setGender] = useState(one("gender"));
  const who = gender === "male" || gender === "female" ? gender : "any";

  return (
    <>
      <Section title={s.account}>
        <Text
          name="email"
          label={s.email}
          type="email"
          autoComplete="email"
          defaultValue={one("email")}
          required
        />
        <Text
          name="password"
          label={s.password}
          type="password"
          autoComplete="new-password"
          required
        />
        <div>
          <Text
            name="phone"
            label={s.phone}
            type="tel"
            autoComplete="tel"
            defaultValue={one("phone")}
            required
          />
          <p className="mt-1 text-xs text-stone-500">
            {t.auth.phoneHint} {s.phonePrivate}
          </p>
        </div>
      </Section>

      <Section title={s.aboutYou}>
        <Text
          name="full_name"
          label={s.fullName}
          autoComplete="name"
          defaultValue={one("full_name")}
          required
        />
        <Text
          name="full_name_bn"
          label={s.nameBn}
          defaultValue={one("full_name_bn")}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <fieldset>
            <legend className="mb-1 block text-sm font-medium text-stone-700">
              {s.gender}
            </legend>
            <div className="flex gap-4 pt-2">
              {(["male", "female"] as const).map((g) => (
                <label
                  key={g}
                  className="flex items-center gap-2 text-sm text-stone-800"
                >
                  <input
                    type="radio"
                    name="gender"
                    value={g}
                    required
                    defaultChecked={gender === g}
                    onChange={() => setGender(g)}
                    className="accent-emerald-700"
                  />
                  {t.common.gender[g]}
                </label>
              ))}
            </div>
          </fieldset>
          <Text
            name="birth_date"
            label={s.birthDate}
            type="date"
            defaultValue={one("birth_date")}
            required
          />
        </div>
        <div>
          <label
            htmlFor="bio"
            className="mb-1 block text-sm font-medium text-stone-700"
          >
            {s.bio}
          </label>
          <textarea
            id="bio"
            name="bio"
            rows={4}
            required
            minLength={10}
            maxLength={2000}
            defaultValue={one("bio")}
            placeholder={s.bioPlaceholder}
            className={input}
          />
        </div>
      </Section>

      <Section title={s.parents} hint={s.parentsHint}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Text
              name="father_name"
              label={s.fatherName}
              defaultValue={one("father_name")}
              required
            />
            <PassedAway
              prefix="father"
              passed={one("father_passed") === "1"}
              death={one("father_death")}
            />
          </div>
          <div className="space-y-2">
            <Text
              name="mother_name"
              label={s.motherName}
              defaultValue={one("mother_name")}
              required
            />
            <PassedAway
              prefix="mother"
              passed={one("mother_passed") === "1"}
              death={one("mother_death")}
            />
          </div>
        </div>
      </Section>

      <Section title={s.spouse[who]} hint={s.spouseHint}>
        <Rows
          initial={many("spouse_names").map((n, i) => [
            n,
            many("spouse_passed")[i] ?? "",
            many("spouse_death")[i] ?? "",
          ])}
          addLabel={s.addSpouse[who]}
          render={(v) => (
            <div className="space-y-2">
              <Text
                name="spouse_name"
                label={s.spouseName[who]}
                defaultValue={v[0]}
                hideLabel
              />
              <PassedAway prefix="spouse" passed={v[1] === "1"} death={v[2]} />
            </div>
          )}
        />
      </Section>

      <Section title={s.children} hint={s.childrenHint}>
        <Rows
          initial={many("child_name").map((n, i) => [
            n,
            many("child_gender")[i] ?? "",
            many("child_passed")[i] ?? "",
            many("child_death")[i] ?? "",
          ])}
          addLabel={s.addChild}
          render={(v) => (
            <div className="space-y-2">
              <div className="flex gap-2">
                <Text
                  name="child_name"
                  label={s.childName}
                  defaultValue={v[0]}
                  hideLabel
                />
                <select
                  name="child_gender"
                  aria-label={s.sonOrDaughter}
                  defaultValue={v[1] ?? ""}
                  className={`${input.replace("w-full", "")} w-44 shrink-0`}
                >
                  <option value="">{s.sonOrDaughter}</option>
                  <option value="male">{s.son}</option>
                  <option value="female">{s.daughter}</option>
                </select>
              </div>
              <PassedAway prefix="child" passed={v[2] === "1"} death={v[3]} />
            </div>
          )}
        />
      </Section>
    </>
  );
}

/**
 * "Passed away" tick box with an optional date of death.
 * Always sends <prefix>_passed ("1" or "") and <prefix>_death, so rows in a list stay lined up.
 */
function PassedAway({
  prefix,
  passed: initial,
  death,
}: {
  prefix: string;
  passed: boolean;
  death?: string;
}) {
  const [passed, setPassed] = useState(initial);
  const { t } = useI18n();
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      <input
        type="hidden"
        name={`${prefix}_passed`}
        value={passed ? "1" : ""}
      />
      <label className="flex items-center gap-2 text-stone-600">
        <input
          type="checkbox"
          checked={passed}
          onChange={(e) => setPassed(e.target.checked)}
          className="accent-stone-600"
        />
        {t.auth.signup.passedAway}
      </label>
      <label
        className={`flex items-center gap-2 whitespace-nowrap text-stone-600 ${passed ? "" : "hidden"}`}
      >
        {t.auth.signup.diedOn}
        <input
          type="date"
          name={`${prefix}_death`}
          defaultValue={death}
          className="rounded-md border border-stone-300 bg-white px-2 py-1 text-sm text-stone-900"
        />
      </label>
    </div>
  );
}

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="space-y-4">
      <legend className="w-full border-b border-stone-200 pb-2">
        <span className="font-semibold text-stone-900">{title}</span>
        {hint && <span className="ml-2 text-sm text-stone-500">{hint}</span>}
      </legend>
      {children}
    </fieldset>
  );
}

function Text({
  name,
  label,
  type = "text",
  autoComplete,
  defaultValue,
  required,
  hideLabel,
}: {
  name: string;
  label: string;
  type?: string;
  autoComplete?: string;
  defaultValue?: string;
  required?: boolean;
  hideLabel?: boolean;
}) {
  return (
    <label className="block min-w-0 flex-1">
      <span
        className={
          hideLabel
            ? "sr-only"
            : "mb-1 block text-sm font-medium text-stone-700"
        }
      >
        {label}
      </span>
      <input
        name={name}
        type={type}
        autoComplete={autoComplete}
        defaultValue={defaultValue}
        required={required}
        placeholder={hideLabel ? label : undefined}
        className={input}
      />
    </label>
  );
}

/** A list of rows that can grow and shrink. Each row's values are its initial field values. */
function Rows({
  initial,
  addLabel,
  render,
}: {
  initial: (string | string[])[];
  addLabel: string;
  render: (values: string[]) => React.ReactNode;
}) {
  const [rows, setRows] = useState(() =>
    (initial.length ? initial : [""]).map((v, i) => ({
      key: i,
      values: Array.isArray(v) ? v : [v],
    })),
  );
  const [next, setNext] = useState(rows.length);
  const { t } = useI18n();

  return (
    <div className="space-y-2">
      {rows.map((row) => (
        <div key={row.key} className="flex items-center gap-2">
          <div className="min-w-0 flex-1">{render(row.values)}</div>
          <button
            type="button"
            onClick={() => setRows((r) => r.filter((x) => x.key !== row.key))}
            aria-label={t.common.remove}
            title={t.common.remove}
            className="rounded-md px-2 py-1 text-lg leading-none text-stone-400 hover:bg-stone-100 hover:text-stone-700"
          >
            ×
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => {
          setRows((r) => [...r, { key: next, values: [""] }]);
          setNext((n) => n + 1);
        }}
        className="text-sm font-medium text-emerald-800 hover:underline"
      >
        + {addLabel}
      </button>
    </div>
  );
}
