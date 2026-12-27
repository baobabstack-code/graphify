"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const BASE_LINKS = [
  { href: "/dashboard", label: "Overview" },
  { href: "/dashboard/repos", label: "Repositories" },
  { href: "/dashboard/search", label: "Search" },
  { href: "/dashboard/wiki", label: "Wiki" },
  { href: "/dashboard/graph", label: "Graph" },
  { href: "/dashboard/chat", label: "Ask" },
  { href: "/dashboard/keys", label: "AI tool keys" },
];

export function NavLinks({ isAdmin = false }: { isAdmin?: boolean }) {
  const pathname = usePathname();
  const links = isAdmin ? [...BASE_LINKS, { href: "/dashboard/admin", label: "Admin" }] : BASE_LINKS;

  return (
    <nav className="space-y-1">
      {links.map((l) => {
        const active =
          l.href === "/dashboard"
            ? pathname === "/dashboard"
            : pathname === l.href || pathname.startsWith(`${l.href}/`);
        return (
          <Link
            key={l.href}
            href={l.href}
            className={`block rounded-lg px-3 py-2 text-sm ${
              active ? "bg-white/10 text-white" : "text-zinc-400 hover:bg-white/5 hover:text-white"
            }`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
