import type { MemberStatus } from "@/lib/types";
import { getI18n } from "@/lib/i18n/server";

/** Shown to signed-in accounts that an admin hasn't approved yet (or has blocked). */
export async function ApprovalNotice({ status }: { status: MemberStatus }) {
  if (status === "approved") return null;
  const { t } = await getI18n();
  return status === "blocked" ? (
    <p className="rounded-md bg-red-50 p-4 text-sm text-red-900">
      {t.common.approval.blocked}
    </p>
  ) : (
    <p className="rounded-md bg-amber-50 p-4 text-sm text-amber-900">
      {t.common.approval.waiting}
    </p>
  );
}
