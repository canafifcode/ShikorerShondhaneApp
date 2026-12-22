import type { MemberStatus } from "@/lib/types";

/** Shown to signed-in accounts that an admin hasn't approved yet (or has blocked). */
export function ApprovalNotice({ status }: { status: MemberStatus }) {
  if (status === "approved") return null;
  return status === "blocked" ? (
    <p className="rounded-md bg-red-50 p-4 text-sm text-red-900">
      This account has been blocked. Contact a family admin if you think this is a mistake.
    </p>
  ) : (
    <p className="rounded-md bg-amber-50 p-4 text-sm text-amber-900">
      Your account is waiting for a family admin to approve it. Once approved, you can see the
      family tree and upload photos and videos.
    </p>
  );
}
