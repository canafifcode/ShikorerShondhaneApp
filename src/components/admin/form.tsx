"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/lib/forms";
import { buttonClass, type ButtonVariant } from "./ui";
import { Busy } from "@/components/motion";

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

const HOLD_MS = 1200;

/**
 * Submit button that disables itself and shows progress while its form is sending.
 * With `confirm`, it asks first: dangerous ones (`variant="danger"`) must be pressed and held
 * until the fill crosses the button; others show the browser's confirm box.
 */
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
  const hold = variant === "danger" && Boolean(confirm);
  const ref = useRef<HTMLButtonElement>(null);
  const holding = useRef<{ started: number; frame: number } | null>(null);
  const [progress, setProgress] = useState(0);
  const [hint, setHint] = useState(false);
  const hintId = useId();

  useEffect(() => {
    if (!hint) return;
    const t = setTimeout(() => setHint(false), 5000);
    return () => clearTimeout(t);
  }, [hint]);
  useEffect(() => () => cancelAnimationFrame(holding.current?.frame ?? 0), []);

  const startHold = () => {
    if (pending || holding.current) return;
    setHint(false);
    const started = performance.now();
    const tick = () => {
      const p = Math.min((performance.now() - started) / HOLD_MS, 1);
      setProgress(p);
      if (p < 1) {
        holding.current = { started, frame: requestAnimationFrame(tick) };
        return;
      }
      holding.current = null;
      setProgress(0);
      // Sends this button's name and value, as a normal click would.
      ref.current?.form?.requestSubmit(ref.current);
    };
    holding.current = { started, frame: requestAnimationFrame(tick) };
  };
  const stopHold = () => {
    const h = holding.current;
    if (!h) return;
    cancelAnimationFrame(h.frame);
    holding.current = null;
    setProgress(0);
    setHint(true); // let go too soon: explain what to do
  };

  const button = (
    <button
      ref={ref}
      type="submit"
      name={name}
      value={value}
      disabled={pending}
      aria-describedby={hold && hint ? hintId : undefined}
      onClick={(e) => {
        if (hold) e.preventDefault(); // only a full hold submits
        else if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
      {...(hold && {
        onPointerDown: (e: React.PointerEvent) => e.button === 0 && startHold(),
        onPointerUp: stopHold,
        onPointerLeave: stopHold,
        onPointerCancel: stopHold,
        onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
        onKeyDown: (e: React.KeyboardEvent) => {
          if ((e.key === "Enter" || e.key === " ") && !e.repeat) {
            e.preventDefault();
            startHold();
          }
        },
        onKeyUp: (e: React.KeyboardEvent) => (e.key === "Enter" || e.key === " ") && stopHold(),
        title: `Press and hold to confirm. ${confirm}`,
      })}
      style={hold ? ({ "--hold": progress } as React.CSSProperties) : undefined}
      className={`relative select-none overflow-hidden ${buttonClass(variant, size)}`}
    >
      {hold && <span className="hold-fill" aria-hidden="true" />}
      <span className="relative">
        <Busy pending={pending} busyText="Saving…">
          {progress > 0 ? "Keep holding…" : children}
        </Busy>
      </span>
    </button>
  );

  if (!hold) return button;
  return (
    <span className="relative inline-flex">
      {button}
      {hint && (
        <span
          id={hintId}
          role="status"
          className="absolute right-0 top-full z-20 mt-1.5 w-64 rounded-md bg-slate-900 p-2.5 text-left text-xs font-normal leading-snug text-white shadow-lg"
        >
          <span className="block font-semibold">Press and hold to confirm</span>
          {confirm}
        </span>
      )}
    </span>
  );
}
