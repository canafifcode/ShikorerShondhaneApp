import { IDLE_LIMIT_MINUTES, MAX_SESSION_DAYS } from "@/lib/session-policy";
import { messagesFor } from "@/lib/i18n";
import { getI18n } from "@/lib/i18n/server";

/** Why someone is back at the login page without having logged out themselves. The admin panel stays in English. */
export async function SignedOutNotice({
  reason,
  tone = "site",
}: {
  reason: string | string[] | undefined;
  tone?: "site" | "admin";
}) {
  if (reason !== "idle" && reason !== "expired") return null;
  const t = tone === "admin" ? messagesFor("en") : (await getI18n()).t;
  const text =
    reason === "idle"
      ? t.common.signedOut.idle(
          IDLE_LIMIT_MINUTES[tone === "admin" ? "admin" : "member"],
        )
      : t.common.signedOut.expired(MAX_SESSION_DAYS);
  return (
    <p
      role="status"
      className={`mb-4 rounded-md p-3 text-sm ${tone === "admin" ? "bg-slate-100 text-slate-700" : "bg-sky-50 text-sky-900"}`}
    >
      {text}
    </p>
  );
}
