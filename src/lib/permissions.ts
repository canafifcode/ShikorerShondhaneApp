import type { Profile } from "@/lib/types";

export type MemberChange = "approve" | "block" | "make_admin" | "remove_admin" | "remove";

type Who = Pick<Profile, "id" | "role" | "status" | "is_super_admin">;

/**
 * Whether `me` (an admin) may make `change` to `target`.
 * Mirrors the database rules in 0004_super_admin.sql and 0011_remove_member.sql, which are the real enforcement;
 * this decides which buttons to show and gives a friendly reason.
 */
export function memberChangeAllowed(me: Who, target: Who, change: MemberChange): string | null {
  if (target.is_super_admin) return "The super admin's account can't be changed here.";
  if (target.id === me.id && (change === "block" || change === "remove_admin" || change === "remove")) {
    return "You can't block or remove yourself, or remove your own admin access.";
  }
  if (change === "remove" && target.role === "admin" && !me.is_super_admin) {
    return "Only the super admin can remove an admin.";
  }
  if ((change === "make_admin" || change === "remove_admin") && !me.is_super_admin) {
    return "Only the super admin can add or remove admins.";
  }
  if (target.role === "admin" && (change === "block" || change === "approve") && !me.is_super_admin) {
    return "Only the super admin can block or unblock an admin.";
  }

  // Changes that wouldn't do anything.
  if (change === "approve" && target.status === "approved") return "Already approved.";
  if (change === "block" && target.status === "blocked") return "Already blocked.";
  if (change === "make_admin" && (target.role === "admin" || target.status !== "approved")) {
    return "Approve the account before making it an admin.";
  }
  if (change === "remove_admin" && target.role !== "admin") return "Not an admin.";
  return null;
}
