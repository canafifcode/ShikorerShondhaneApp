"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/members", label: "Members" },
  { href: "/admin/suggestions", label: "Suggestions" },
  { href: "/admin/people", label: "People" },
  { href: "/admin/tree", label: "Tree builder" },
  { href: "/admin/branches", label: "Branches" },
  { href: "/admin/events", label: "Events" },
  { href: "/admin/media", label: "Uploads" },
];

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-1 md:flex-col md:space-y-1 md:gap-0 md:overflow-visible md:pb-0">
      {NAV.map((item) => {
        const active =
          item.href === "/admin"
            ? pathname === "/admin"
            : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`block shrink-0 whitespace-nowrap rounded-md px-3 py-2 text-sm ${active ? "bg-slate-800 font-medium text-white" : "hover:bg-slate-800 hover:text-white"}`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
