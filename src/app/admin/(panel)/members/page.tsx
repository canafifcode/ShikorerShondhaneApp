import Link from "next/link";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { SubmitButton } from "@/components/admin/form";
import { Badge, PageHeader, buttonClass, inputClass } from "@/components/admin/ui";
import type { Person, Profile } from "@/lib/types";
import { formatPhone } from "@/lib/phone";
import { memberChangeAllowed, type MemberChange } from "@/lib/permissions";
import { linkPerson, updateMember } from "./actions";
import { personLabel } from "../people/person-fields";

export const metadata: Metadata = { title: "Members" };

const STATUS_COLOR = { pending: "amber", approved: "green", blocked: "red" } as const;

type Brief = Pick<Person, "id" | "full_name" | "nickname" | "birth_date">;

const BUTTONS: {
  change: MemberChange;
  label: string;
  variant: "success" | "danger" | "secondary";
  confirm?: (name: string) => string;
}[] = [
  { change: "approve", label: "Approve", variant: "success" },
  {
    change: "block",
    label: "Block",
    variant: "danger",
    confirm: (n) => `Block ${n}? They will lose access to the tree and photos.`,
  },
  {
    change: "make_admin",
    label: "Make admin",
    variant: "secondary",
    confirm: (n) => `Make ${n} an admin? They will be able to manage the tree, events and members.`,
  },
  {
    change: "remove_admin",
    label: "Remove admin",
    variant: "secondary",
    confirm: (n) => `Remove admin access from ${n}?`,
  },
  {
    change: "remove",
    label: "Remove",
    variant: "danger",
    confirm: (n) =>
      `Remove ${n}'s account? They won't be able to log in, and their join request and own photos are deleted. Their place in the family tree and the photos they shared stay. This can't be undone; they would have to sign up again.`,
  },
];

export default async function MembersPage() {
  const { profile: me } = await requireAdmin();
  const supabase = await createClient();
  const [{ data: profiles }, { data: people }, { data: requests }] = await Promise.all([
    supabase
      .from("profiles")
      .select("*")
      .order("status") // pending first (enum order)
      .order("created_at", { ascending: false })
      .returns<Profile[]>(),
    supabase.from("persons").select("id, full_name, nickname, birth_date").order("full_name").returns<Brief[]>(),
    supabase.from("join_requests").select("profile_id").returns<{ profile_id: string }[]>(),
  ]);
  const hasRequest = new Set(requests?.map((r) => r.profile_id));
  /** Has family details waiting to go into the tree (approved or not). */
  const needsTree = (p: Profile) => p.status !== "blocked" && !p.person_id && hasRequest.has(p.id);

  const linked = new Set(profiles?.map((p) => p.person_id).filter(Boolean));
  const byId = new Map(people?.map((p) => [p.id, p]));

  return (
    <div>
      <PageHeader
        title="Members"
        description={
          me.is_super_admin
            ? "Review new members' join requests to place them in the family tree, manage admins, and link accounts to their tree entries."
            : "Review new members' join requests to place them in the family tree, and link accounts to their tree entries. Only the super admin can add, remove or block admins."
        }
      />
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Joined</th>
              <th className="px-4 py-3 font-medium">In the family tree as</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {profiles?.map((p) => {
              const current = p.person_id ? byId.get(p.person_id) : undefined;
              return (
                <tr key={p.id} className="align-top">
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">
                      {p.full_name || "(no name)"}
                      {p.id === me.id && <span className="ml-2 text-xs font-normal text-slate-400">you</span>}
                    </p>
                    <p className="text-xs text-slate-500">{p.email}</p>
                    <p className="text-xs text-slate-500">{formatPhone(p.phone) ?? <span className="text-amber-700">No phone number</span>}</p>
                  </td>
                  <td className="space-x-1 px-4 py-3">
                    <Badge color={STATUS_COLOR[p.status]}>{p.status}</Badge>
                    {p.status === "approved" && !p.person_id && <Badge color="amber">not in tree</Badge>}
                    {p.is_super_admin ? (
                      <Badge color="blue">super admin</Badge>
                    ) : (
                      p.role === "admin" && <Badge color="blue">admin</Badge>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                    {new Date(p.created_at).toLocaleDateString("en-GB")}
                  </td>
                  <td className="px-4 py-3">
                    <form action={linkPerson} className="flex gap-2">
                      <input type="hidden" name="id" value={p.id} />
                      <select name="person_id" defaultValue={p.person_id ?? ""} className={`${inputClass} min-w-48 py-1`}>
                        <option value="">Not linked</option>
                        {people
                          ?.filter((x) => x.id === p.person_id || !linked.has(x.id))
                          .map((x) => (
                            <option key={x.id} value={x.id}>
                              {personLabel(x)}
                            </option>
                          ))}
                      </select>
                      <SubmitButton variant="secondary" size="sm">
                        Save
                      </SubmitButton>
                    </form>
                    {current && (
                      <Link href={`/admin/people/${current.id}`} className="mt-1 inline-block text-xs text-slate-500 hover:underline">
                        Open {current.full_name} →
                      </Link>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {/* Until they're in the tree, their join request waits here, even if someone pressed Approve. */}
                    {needsTree(p) && (
                      <div className="mb-2 flex justify-end">
                        <Link href={`/admin/members/${p.id}`} className={buttonClass("success", "sm")}>
                          Review and add to tree
                        </Link>
                      </div>
                    )}
                    <form action={updateMember} className="flex flex-wrap justify-end gap-2">
                      <input type="hidden" name="id" value={p.id} />
                      {BUTTONS.filter((b) => !memberChangeAllowed(me, p, b.change)).map((b) => (
                        <SubmitButton
                          key={b.change}
                          name="change"
                          value={b.change}
                          variant={b.variant}
                          size="sm"
                          confirm={
                            b.change === "approve" && needsTree(p)
                              ? `Approve ${p.full_name || p.email || "this member"} without adding them to the family tree? They won't appear in People or the tree until you use "Review and add to tree".`
                              : b.confirm?.(p.full_name || p.email || "this member")
                          }
                        >
                          {b.label}
                        </SubmitButton>
                      ))}
                      {p.is_super_admin && <span className="text-xs text-slate-400">Protected</span>}
                    </form>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
