import Link from "next/link";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { adminLogout } from "../login/actions";

// The admin check must finish before anything renders, so this layout blocks.
export const instant = false;

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin" },
  robots: { index: false },
};

const NAV = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/members", label: "Members" },
  // Next: People & relationships, Branches, Events, Media review
];

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const { profile } = await requireAdmin();

  return (
    <div className="flex flex-1 bg-slate-50">
      <aside className="flex w-56 shrink-0 flex-col bg-slate-900 text-slate-200">
        <div className="px-5 py-4">
          <p className="text-xs uppercase tracking-wider text-slate-400">Admin panel</p>
          <p className="font-semibold text-white">Shikorer Shondhane</p>
        </div>
        <nav className="flex-1 space-y-1 px-3">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="block rounded-md px-3 py-2 text-sm hover:bg-slate-800 hover:text-white"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-slate-800 px-5 py-4 text-sm">
          <p className="truncate text-slate-300">{profile.full_name || "Admin"}</p>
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
      <main className="flex-1 p-8">{children}</main>
    </div>
  );
}
