import type { Metadata } from "next";
import { auth } from "@/auth";

export const metadata: Metadata = { title: "Dashboard" };

const STEPS = [
  { title: "Connect GitHub", body: "Install our GitHub App and choose which repos to map.", phase: "Coming next" },
  { title: "Explore", body: "Browse the wiki and interactive graph for each repo.", phase: "Soon" },
  { title: "Connect your AI tools", body: "Create a key and plug in Cursor, Claude Code, Gemini CLI or Antigravity.", phase: "Soon" },
];

export default async function DashboardPage() {
  const session = await auth();
  const firstName = session?.user?.name?.split(" ")[0];

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-2xl font-semibold">Welcome{firstName ? `, ${firstName}` : ""} 👋</h1>
      <p className="mt-2 text-zinc-400">Your account is ready. Here&apos;s what&apos;s coming to your workspace.</p>

      <div className="mt-8 rounded-2xl border border-dashed border-white/15 bg-zinc-950/50 p-10 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-green-500/10 text-green-400">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="M12 5v14M5 12h14" />
          </svg>
        </div>
        <h2 className="text-lg font-medium">No repositories yet</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">
          Connecting GitHub repos is the next feature being built. Once it&apos;s live you&apos;ll be able to add repos here.
        </p>
        <button disabled className="mt-6 cursor-not-allowed rounded-lg bg-green-600/40 px-5 py-2.5 text-sm font-medium text-white/70">
          Connect GitHub (coming soon)
        </button>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {STEPS.map((s, i) => (
          <div key={s.title} className="rounded-xl border border-white/10 bg-zinc-950/60 p-5">
            <div className="flex items-center justify-between">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/5 text-xs text-zinc-300">{i + 1}</span>
              <span className="text-[10px] uppercase tracking-wide text-zinc-500">{s.phase}</span>
            </div>
            <h3 className="mt-3 font-medium">{s.title}</h3>
            <p className="mt-1 text-sm text-zinc-400">{s.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
