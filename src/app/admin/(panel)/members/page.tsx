import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";
import { updateMember } from "./actions";

export const metadata: Metadata = { title: "Members" };

const STATUS_STYLE: Record<Profile["status"], string> = {
  pending: "bg-amber-100 text-amber-900",
  approved: "bg-emerald-100 text-emerald-900",
  blocked: "bg-red-100 text-red-900",
};

export default async function MembersPage() {
  const { profile: me } = await requireAdmin();
  const supabase = await createClient();
  const { data: profiles } = await supabase
    .from("profiles")
    .select("*")
    .order("status") // pending first (enum order)
    .order("created_at", { ascending: false })
    .returns<Profile[]>();

  return (
    <div>
      <h1 className="mb-6 text-2xl font-semibold text-slate-900">Members</h1>
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Role</th>
              <th className="px-4 py-3 font-medium">Joined</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {profiles?.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-3 font-medium text-slate-900">
                  {p.full_name || "(no name)"}
                  {p.id === me.id && <span className="ml-2 text-xs text-slate-400">you</span>}
                  <p className="text-xs font-normal text-slate-500">{p.email}</p>
                </td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[p.status]}`}>
                    {p.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-slate-600">{p.role}</td>
                <td className="px-4 py-3 text-slate-600">
                  {new Date(p.created_at).toLocaleDateString("en-GB")}
                </td>
                <td className="px-4 py-3">
                  <form action={updateMember} className="flex justify-end gap-2">
                    <input type="hidden" name="id" value={p.id} />
                    {p.status !== "approved" && <ActionButton change="approve" label="Approve" primary />}
                    {p.id !== me.id && p.status !== "blocked" && <ActionButton change="block" label="Block" />}
                    {p.role === "member" && p.status === "approved" && (
                      <ActionButton change="make_admin" label="Make admin" />
                    )}
                    {p.role === "admin" && p.id !== me.id && (
                      <ActionButton change="remove_admin" label="Remove admin" />
                    )}
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ActionButton({ change, label, primary }: { change: string; label: string; primary?: boolean }) {
  return (
    <button
      name="change"
      value={change}
      className={
        primary
          ? "rounded-md bg-slate-900 px-3 py-1 text-xs font-medium text-white hover:bg-slate-700"
          : "rounded-md border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
      }
    >
      {label}
    </button>
  );
}
