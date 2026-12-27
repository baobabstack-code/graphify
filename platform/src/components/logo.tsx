import Link from "next/link";

export function Logo({ name }: { name: string }) {
  return (
    <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
      <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden>
        <circle cx="16" cy="7" r="4" fill="#22c55e" />
        <circle cx="6" cy="24" r="4" fill="#16a34a" />
        <circle cx="26" cy="24" r="4" fill="#16a34a" />
        <path d="M16 11v6M16 17L7.5 21M16 17l8.5 4" stroke="#4ade80" strokeWidth="2" fill="none" />
      </svg>
      <span>{name}</span>
    </Link>
  );
}
