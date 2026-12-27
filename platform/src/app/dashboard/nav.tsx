"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/dashboard", label: "Overview", ready: true },
  { href: "/dashboard/repos", label: "Repositories", ready: false },
  { href: "/dashboard/wiki", label: "Wiki", ready: false },
  { href: "/dashboard/graph", label: "Graph", ready: false },
  { href: "/dashboard/chat", label: "Ask", ready: false },
  { href: "/dashboard/keys", label: "AI tool keys", ready: false },
];

export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav className="space-y-1">
      {LINKS.map((l) =>
        l.ready ? (
          <Link
            key={l.href}
            href={l.href}
            className={`block rounded-lg px-3 py-2 text-sm ${
              pathname === l.href ? "bg-white/10 text-white" : "text-zinc-400 hover:bg-white/5 hover:text-white"
            }`}
          >
            {l.label}
          </Link>
        ) : (
          <span key={l.href} className="flex cursor-not-allowed items-center justify-between rounded-lg px-3 py-2 text-sm text-zinc-600">
            {l.label}
            <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] uppercase tracking-wide">soon</span>
          </span>
        ),
      )}
    </nav>
  );
}
