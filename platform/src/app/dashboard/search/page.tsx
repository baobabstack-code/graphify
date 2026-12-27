import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { queryRepoGraph } from "@/lib/repo-artifacts";
import { SearchClient, type SearchHit } from "./search-client";

export const metadata: Metadata = { title: "Search" };
export const dynamic = "force-dynamic";

export default async function SearchPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const repos = await db.repository.findMany({
    where: { userId: session.user.id, status: "READY" },
    orderBy: { lastIndexedAt: "desc" },
    select: { id: true, fullName: true },
  });

  if (repos.length === 0) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <h1 className="text-2xl font-semibold text-white">Cross-Repo Search</h1>
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-6 text-sm text-zinc-400">
          No indexed repositories yet.{" "}
          <Link href="/dashboard/repos" className="text-emerald-400 hover:underline">
            Add &amp; index a repository
          </Link>{" "}
          first to search across your codebases.
        </div>
      </div>
    );
  }

  const perRepo = Math.max(8, Math.ceil(30 / repos.length));
  const initialResults: SearchHit[] = [];
  for (const repo of repos) {
    const res = queryRepoGraph(repo.id, { limit: perRepo });
    for (const node of res.nodes) {
      initialResults.push({ repoId: repo.id, repoFullName: repo.fullName, ...node });
    }
  }
  initialResults.sort((a, b) => b.degree - a.degree);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white">Cross-Repo Search</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Search symbols, functions, classes, and file paths across all of your indexed repositories at once.
        </p>
      </div>
      <SearchClient totalRepos={repos.length} initialResults={initialResults.slice(0, 30)} />
    </div>
  );
}
