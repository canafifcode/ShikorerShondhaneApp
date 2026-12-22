import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { ApprovalNotice } from "@/components/approval-notice";

export const metadata: Metadata = { title: "My account" };

export default async function AccountPage() {
  const { user, profile } = await requireUser("/account");

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <h1 className="text-2xl font-semibold">My account</h1>
      <ApprovalNotice status={profile.status} />
      <dl className="divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white">
        <Row label="Name" value={profile.full_name || "—"} />
        <Row label="Email" value={user.email ?? "—"} />
        <Row label="Status" value={profile.status} />
        <Row label="Linked to family tree" value={profile.person_id ? "Yes" : "Not yet"} />
      </dl>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between px-4 py-3 text-sm">
      <dt className="text-stone-500">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
