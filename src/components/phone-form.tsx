"use client";

import { useActionState, useState } from "react";
import { updatePhone } from "@/app/(site)/account/actions";
import { formatPhone } from "@/lib/phone";
import { useI18n } from "@/components/i18n";
import { Busy } from "@/components/motion";

/** The account's phone number, with a way to add or change it. */
export function PhoneForm({ phone }: { phone: string | null }) {
  const [editing, setEditing] = useState(!phone);
  const [state, action, pending] = useActionState(updatePhone, {});
  const { t } = useI18n();
  const m = t.account.phone;
  // The page gives this a new key when the number changes, so a save starts it afresh.
  if (!editing) {
    return (
      <div className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm">
        <span className="text-stone-500">{m.label}</span>
        <span className="flex items-center gap-3 font-medium">
          {formatPhone(phone)}
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="text-xs font-normal text-emerald-800 hover:underline"
          >
            {m.change}
          </button>
        </span>
      </div>
    );
  }

  return (
    <form
      action={action}
      className={`space-y-2 px-5 py-3.5 text-sm ${phone ? "" : "bg-amber-50"}`}
    >
      <label className="block">
        <span className="mb-1 block font-medium text-stone-700">
          {phone ? m.newNumber : m.add}
        </span>
        <div className="flex gap-2">
          <input
            name="phone"
            type="tel"
            autoComplete="tel"
            required
            defaultValue={phone ?? ""}
            className="block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-stone-900 shadow-sm focus:border-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-200"
          />
          <button
            type="submit"
            disabled={pending}
            className="relative shrink-0 overflow-hidden rounded-md bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            <Busy pending={pending} busyText={m.saving}>
              {m.save}
            </Busy>
          </button>
        </div>
      </label>
      <p className="text-xs text-stone-500">
        {t.auth.phoneHint} {m.private}
      </p>
      {state.error && (
        <p role="alert" className="text-red-700">
          {state.error}
        </p>
      )}
    </form>
  );
}
