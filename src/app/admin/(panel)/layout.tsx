import Link from "next/link";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { Logo } from "@/components/logo";
import { AdminNav } from "@/components/admin/nav";
import { adminLogout } from "../login/actions";

// The admin check must finish before anything renders, so this layout blocks.
export const instant = false;

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin" },
  robots: { index: false },
};

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const { profile } = await requireAdmin();

  return (
    <div className="flex flex-1 bg-slate-50">
      <aside className="flex w-56 shrink-0 flex-col bg-slate-900 text-slate-200">
        <div className="flex items-center gap-3 px-5 py-4">
          <span className="rounded-md bg-white p-1">
            <Logo size={32} />
          </span>
          <div>
            <p className="text-xs uppercase tracking-wider text-slate-400">Admin panel</p>
            <p className="font-semibold text-white">Shikorer Shondhane</p>
          </div>
        </div>
        <AdminNav />
        <div className="border-t border-slate-800 px-5 py-4 text-sm">
          <p className="truncate text-slate-300">{profile.full_name || "Admin"}</p>
          <p className="text-xs text-slate-500">{profile.is_super_admin ? "Super admin" : "Admin"}</p>
          <div className="mt-2 flex gap-4">
            <Link href="/" className="text-slate-400 hover:text-white">
              View site
            </Link>
            <form action={adminLogout}>
              <button className="text-slate-400 hover:text-white">Sign out</button>
            </form>
          </div>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-8">{children}</main>
    </div>
  );
}
