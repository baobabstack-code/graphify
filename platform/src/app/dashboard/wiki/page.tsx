import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { queryRepoGraph, readRepoWiki } from "@/lib/repo-artifacts";

export const dynamic = "force-dynamic";

export default async function WikiPage({
  searchParams,
}: {
  searchParams: Promise<{ repo?: string; page?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const params = await searchParams;
  const repos = await db.repository.findMany({
    where: { userId: session.user.id, status: "READY" },
    orderBy: { lastIndexedAt: "desc" },
  });

  if (repos.length === 0) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-white">Wiki & Architecture Report</h1>
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-6 text-sm text-zinc-400">
          No indexed repositories yet.{" "}
          <Link href="/dashboard/repos" className="text-emerald-400 hover:underline">
            Add &amp; index a repository
          </Link>{" "}
          to generate its architecture report and wiki.
        </div>
      </div>
    );
  }

  const activeRepo = repos.find((r) => r.id === params.repo) ?? repos[0];
  const { report, pages } = readRepoWiki(activeRepo.id);
  const graphSummary = queryRepoGraph(activeRepo.id, { limit: 12 });
  const activePageSlug = params.page || null;
  const activeWikiPage = activePageSlug
    ? pages.find((p) => p.slug === activePageSlug) ?? null
    : null;

  const displayedMarkdown = activeWikiPage ? activeWikiPage.content : report;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">Wiki & Architecture Report</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Auto-generated architecture map and community breakdown for your indexed repositories.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {repos.map((r) => (
            <Link
              key={r.id}
              href={`/dashboard/wiki?repo=${r.id}`}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                r.id === activeRepo.id
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                  : "border-white/10 bg-white/[0.02] text-zinc-400 hover:text-white"
              }`}
            >
              {r.fullName}
            </Link>
          ))}
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
          <div className="text-xs text-zinc-500">Nodes</div>
          <div className="mt-1 text-xl font-semibold text-white">
            {activeRepo.nodeCount.toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
          <div className="text-xs text-zinc-500">Edges</div>
          <div className="mt-1 text-xl font-semibold text-white">
            {activeRepo.edgeCount.toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
          <div className="text-xs text-zinc-500">Communities</div>
          <div className="mt-1 text-xl font-semibold text-white">
            {activeRepo.communityCount.toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
          <div className="text-xs text-zinc-500">Commit</div>
          <div className="mt-1 font-mono text-sm text-emerald-400">
            {activeRepo.lastCommitSha?.slice(0, 7) ?? "—"}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-4">
        {/* Left column: wiki pages + top communities */}
        <div className="space-y-4 lg:col-span-1">
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Pages
            </h2>
            <div className="mt-2 space-y-1">
              <Link
                href={`/dashboard/wiki?repo=${activeRepo.id}`}
                className={`block rounded-lg px-2.5 py-1.5 text-xs ${
                  !activeWikiPage
                    ? "bg-white/10 text-white"
                    : "text-zinc-400 hover:bg-white/5 hover:text-white"
                }`}
              >
                GRAPH_REPORT.md
              </Link>
              {pages.map((p) => (
                <Link
                  key={p.slug}
                  href={`/dashboard/wiki?repo=${activeRepo.id}&page=${encodeURIComponent(p.slug)}`}
                  className={`block truncate rounded-lg px-2.5 py-1.5 text-xs ${
                    activeWikiPage?.slug === p.slug
                      ? "bg-white/10 text-white"
                      : "text-zinc-400 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  {p.title}
                </Link>
              ))}
            </div>
          </div>

          {graphSummary.communities.length > 0 && (
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Top Communities
              </h2>
              <div className="mt-2 space-y-2">
                {graphSummary.communities.slice(0, 12).map((c) => (
                  <Link
                    key={c.id}
                    href={`/dashboard/graph?repo=${activeRepo.id}&community=${c.id}`}
                    className="block rounded-lg border border-white/5 bg-white/[0.02] p-2 hover:border-emerald-500/30"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-white">Community #{c.id}</span>
                      <span className="text-emerald-400">{c.count} nodes</span>
                    </div>
                    {c.sampleLabels.length > 0 && (
                      <div className="mt-1 truncate text-[11px] text-zinc-500">
                        {c.sampleLabels.join(", ")}
                      </div>
                    )}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Main document viewer */}
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-6 lg:col-span-3">
          {displayedMarkdown ? (
            <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-zinc-200">
              {displayedMarkdown}
            </pre>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-zinc-400">
                No <code className="text-zinc-200">GRAPH_REPORT.md</code> file was generated for this
                repository yet. Here are the highest-centrality symbols from{" "}
                <code className="text-zinc-200">graph.json</code>:
              </p>
              <div className="space-y-2">
                {graphSummary.nodes.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-lg border border-white/5 bg-black/30 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-white">{n.label}</span>
                      <span className="text-emerald-400">{n.degree} connections</span>
                    </div>
                    {n.sourceFile && (
                      <div className="mt-0.5 font-mono text-[11px] text-zinc-500">
                        {n.sourceFile}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
