import type { Metadata } from "next";
import Link from "next/link";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { getUserEntitlements } from "@/lib/plans";

export const metadata: Metadata = { title: "Dashboard" };

const STEPS = [
  { title: "Connect GitHub", body: "Add public repos now or install our GitHub App for private repos.", phase: "Live" },
  { title: "Explore & Search", body: "Browse the wiki, interactive graph, and cross-repo symbol search.", phase: "Live" },
  { title: "Connect your AI tools", body: "Create a personal key and plug in Cursor, Claude Code, Gemini CLI, OpenHands, or Antigravity.", phase: "Live" },
];

export default async function DashboardPage() {
  const session = await auth();
  const userId = session!.user.id;
  const firstName = session?.user?.name?.split(" ")[0];

  const [repos, quota] = await Promise.all([
    db.repository.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      take: 5,
    }),
    getUserEntitlements(userId),
  ]);

  const readyCount = repos.filter((r) => r.status === "READY").length;
  const totalNodes = repos.reduce((sum, r) => sum + r.nodeCount, 0);

  return (
    <div className="mx-auto max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold">Welcome{firstName ? `, ${firstName}` : ""} 👋</h1>
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-300 ring-1 ring-emerald-500/30">
              {quota.planLabel}
            </span>
          </div>
          <p className="mt-1 text-sm text-zinc-400">
            {quota.repoCount} / {quota.maxRepos} repositories · {quota.activeKeyCount} / {quota.maxKeys} active MCP keys
          </p>
        </div>
        <Link
          href="/dashboard/repos"
          className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-green-500"
        >
          {repos.length > 0 ? "Manage repositories" : "Add repository"}
        </Link>
      </div>

      {repos.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-white/15 bg-zinc-950/50 p-10 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-green-500/10 text-green-400">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M12 5v14M5 12h14" />
            </svg>
          </div>
          <h2 className="text-lg font-medium">No repositories yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">
            Add your first GitHub repository to build its code map, wiki articles, and interactive graph.
          </p>
          <Link
            href="/dashboard/repos"
            className="mt-6 inline-block rounded-lg bg-green-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-green-500"
          >
            Connect a repository
          </Link>
        </div>
      ) : (
        <div className="mt-8 space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-white/10 bg-zinc-950/60 p-4">
              <p className="text-xs text-zinc-400">Repositories</p>
              <p className="mt-1 text-2xl font-semibold">{repos.length}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-zinc-950/60 p-4">
              <p className="text-xs text-zinc-400">Indexed &amp; ready</p>
              <p className="mt-1 text-2xl font-semibold text-green-400">{readyCount}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-zinc-950/60 p-4">
              <p className="text-xs text-zinc-400">Total code nodes</p>
              <p className="mt-1 text-2xl font-semibold">{totalNodes.toLocaleString()}</p>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-zinc-950/60">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <h2 className="text-sm font-medium">Recent repositories</h2>
              <Link href="/dashboard/repos" className="text-xs text-green-400 hover:underline">
                View all
              </Link>
            </div>
            <div className="divide-y divide-white/5">
              {repos.map((r) => (
                <div key={r.id} className="flex items-center justify-between px-4 py-3 text-sm">
                  <div>
                    <span className="font-medium">{r.fullName}</span>
                    <span className="ml-2 font-mono text-xs text-zinc-500">{r.defaultBranch}</span>
                  </div>
                  <span className="text-xs text-zinc-400">
                    {r.status === "READY"
                      ? `${r.nodeCount.toLocaleString()} nodes · ${r.edgeCount.toLocaleString()} edges`
                      : r.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {STEPS.map((s, i) => (
          <div key={s.title} className="rounded-xl border border-white/10 bg-zinc-950/60 p-5">
            <div className="flex items-center justify-between">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/5 text-xs text-zinc-300">
                {i + 1}
              </span>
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
