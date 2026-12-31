"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/forms";
import { useI18n } from "@/components/i18n";
import { Busy } from "@/components/motion";

type Field = {
  name: string;
  label: string;
  type?: string;
  autoComplete?: string;
};

type Props = {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  fields: Field[];
  submitLabel: string;
  next?: string;
  tone?: "site" | "admin";
};

export function AuthForm({ action, fields, submitLabel, next, tone = "site" }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  const { t } = useI18n();
  const button =
    tone === "admin"
      ? "bg-slate-900 hover:bg-slate-800 focus-visible:outline-slate-900"
      : "bg-emerald-700 hover:bg-emerald-800 focus-visible:outline-emerald-700";

  if (state.message) {
    return (
      <p role="status" className="rounded-md bg-emerald-50 p-4 text-sm text-emerald-900">
        {state.message}
      </p>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      {next && <input type="hidden" name="next" value={next} />}
      {fields.map((f) => (
        <div key={f.name}>
          <label htmlFor={f.name} className="mb-1 block text-sm font-medium text-stone-700">
            {f.label}
          </label>
          <input
            id={f.name}
            name={f.name}
            type={f.type ?? "text"}
            autoComplete={f.autoComplete}
            required
            className="block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-stone-900 shadow-sm focus:border-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-200"
          />
        </div>
      ))}

      {state.error && (
        <p role="alert" className="text-sm text-red-700">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className={`relative w-full overflow-hidden rounded-md px-4 py-2 font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60 ${button}`}
      >
        <Busy pending={pending} busyText={t.common.pleaseWait}>
          {submitLabel}
        </Busy>
      </button>
    </form>
  );
}
