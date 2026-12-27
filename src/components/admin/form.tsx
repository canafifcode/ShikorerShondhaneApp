"use client";

import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/lib/forms";
import { buttonClass, type ButtonVariant } from "./ui";

export { buttonClass, type ButtonVariant };

type Action = (state: FormState, formData: FormData) => Promise<FormState>;

/**
 * A form whose server action returns { error } or { message }.
 * Shows the result under the fields, and clears the fields after success if `resetOnSuccess`.
 */
export function ActionForm({
  action,
  submitLabel,
  children,
  resetOnSuccess = false,
  className = "space-y-4",
}: {
  action: Action;
  submitLabel: string;
  children: React.ReactNode;
  resetOnSuccess?: boolean;
  className?: string;
}) {
  const [state, formAction] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (resetOnSuccess && state.message) ref.current?.reset();
  }, [state, resetOnSuccess]);

  return (
    <form ref={ref} action={formAction} className={className}>
      {children}
      <div className="flex items-center gap-3">
        <SubmitButton>{submitLabel}</SubmitButton>
        {state.error && (
          <p role="alert" className="text-sm text-red-700">
            {state.error}
          </p>
        )}
        {state.message && (
          <p role="status" className="text-sm text-emerald-700">
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}

/** Submit button that disables itself while its form is sending. */
export function SubmitButton({
  children,
  variant = "primary",
  size = "md",
  name,
  value,
  confirm,
}: {
  children: React.ReactNode;
  variant?: ButtonVariant;
  size?: "sm" | "md";
  name?: string;
  value?: string;
  /** Ask before submitting, e.g. for deletes. */
  confirm?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={pending}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
      className={buttonClass(variant, size)}
    >
      {pending ? "Saving…" : children}
    </button>
  );
}
