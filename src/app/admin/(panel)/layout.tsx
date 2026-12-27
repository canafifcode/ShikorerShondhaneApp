import Link from "next/link";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { Logo } from "@/components/logo";
import { AdminNav } from "@/components/admin/nav";
import { IdleTimeout } from "@/components/idle-timeout";
import { ThemeToggle } from "@/components/theme-toggle";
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
    <div className="flex flex-1 flex-col bg-slate-50 md:flex-row">
      <aside className="keep-colors flex shrink-0 flex-col bg-slate-900 text-slate-200 md:w-56">
        <div className="flex items-center gap-3 px-4 py-3 md:px-5 md:py-4">
          <span className="shrink-0 rounded-full bg-stone-100 p-1">
            <Logo size={32} className="md:h-10 md:w-10" />
          </span>
          <div>
            <p className="text-xs uppercase tracking-wider text-slate-400">Admin panel</p>
            <p className="font-semibold text-white">Shikorer Shondhane</p>
          </div>
        </div>
        <AdminNav />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-800 px-4 py-2 text-sm md:block md:px-5 md:py-4">
          <p className="truncate text-slate-300">{profile.full_name || "Admin"}</p>
          <p className="text-xs text-slate-500">{profile.is_super_admin ? "Super admin" : "Admin"}</p>
          <div className="ml-auto flex items-center gap-4 md:ml-0 md:mt-2">
            <Link href="/" className="text-slate-400 hover:text-white">
              View site
            </Link>
            <form action={adminLogout}>
              <button className="text-slate-400 hover:text-white">Sign out</button>
            </form>
            <ThemeToggle className="-my-2 ml-auto text-slate-400 hover:bg-slate-800 hover:text-white" />
          </div>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 sm:p-6 md:p-8">{children}</main>
      <IdleTimeout area="admin" />
    </div>
  );
}
