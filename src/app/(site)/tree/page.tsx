import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { ApprovalNotice } from "@/components/approval-notice";

export const metadata: Metadata = { title: "Family tree" };

export default async function TreePage() {
  const { profile } = await requireUser("/tree");

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Family tree</h1>
      {profile.status === "approved" ? (
        <p className="text-stone-600">The interactive tree viewer is the next step to build.</p>
      ) : (
        <ApprovalNotice status={profile.status} />
      )}
    </div>
  );
}
