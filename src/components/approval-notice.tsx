import type { MemberStatus } from "@/lib/types";
import { getI18n } from "@/lib/i18n/server";

/** Shown to signed-in accounts that an admin hasn't approved yet (or has blocked). */
export async function ApprovalNotice({ status }: { status: MemberStatus }) {
  if (status === "approved") return null;
  const { t } = await getI18n();
  return status === "blocked" ? (
    <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-relaxed text-red-900">
      {t.common.approval.blocked}
    </p>
  ) : (
    <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-900">
      {t.common.approval.waiting}
    </p>
  );
}
