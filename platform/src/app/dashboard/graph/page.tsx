import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { hasRepoGraphHtml } from "@/lib/repo-artifacts";
import { GraphExplorer } from "./graph-explorer";

export const dynamic = "force-dynamic";

export default async function GraphPage({
  searchParams,
}: {
  searchParams: Promise<{ repo?: string; community?: string }>;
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
        <h1 className="text-2xl font-semibold text-white">Knowledge Graph</h1>
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-6 text-sm text-zinc-400">
          No indexed repositories yet.{" "}
          <Link href="/dashboard/repos" className="text-emerald-400 hover:underline">
            Add &amp; index a repository
          </Link>{" "}
          to explore its knowledge graph.
        </div>
      </div>
    );
  }

  const repoOptions = repos.map((r) => ({
    id: r.id,
    fullName: r.fullName,
    nodeCount: r.nodeCount,
    edgeCount: r.edgeCount,
    communityCount: r.communityCount,
    hasGraphHtml: hasRepoGraphHtml(r.id),
  }));

  const initialRepoId =
    repoOptions.find((r) => r.id === params.repo)?.id ?? repoOptions[0].id;
  const initialCommunity =
    params.community && !Number.isNaN(Number(params.community))
      ? Number(params.community)
      : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white">Knowledge Graph</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Explore the interactive map or search across symbols, files, and communities.
        </p>
      </div>
      <GraphExplorer
        repos={repoOptions}
        initialRepoId={initialRepoId}
        initialCommunity={initialCommunity}
      />
    </div>
  );
}
