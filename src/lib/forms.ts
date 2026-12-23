import type { ZodError } from "zod";

/** Result of a form's server action, shown by the form. */
export type FormState = { error?: string; message?: string };

export function firstIssue(error: ZodError): FormState {
  return { error: error.issues[0]?.message ?? "Please check the form." };
}

/** Empty form fields become null, so optional columns are cleared rather than set to "". */
export function blankToNull(value: FormDataEntryValue | null) {
  const s = typeof value === "string" ? value.trim() : "";
  return s === "" ? null : s;
}
