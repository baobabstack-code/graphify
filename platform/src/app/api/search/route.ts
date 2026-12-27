import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { queryRepoGraph } from "@/lib/repo-artifacts";

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const q = (request.nextUrl.searchParams.get("q") ?? "").trim();
  const limit = Math.min(100, Math.max(1, Number(request.nextUrl.searchParams.get("limit") ?? 60)));

  const repos = await db.repository.findMany({
    where: { userId: session.user.id, status: "READY" },
    orderBy: { lastIndexedAt: "desc" },
    select: { id: true, fullName: true, defaultBranch: true },
  });

  if (repos.length === 0) {
    return NextResponse.json({ query: q, totalRepos: 0, results: [] });
  }

  const perRepo = Math.max(10, Math.ceil(limit / repos.length));
  const results: Array<{
    repoId: string;
    repoFullName: string;
    id: string;
    label: string;
    sourceFile: string;
    community: number | null;
    degree: number;
    neighbors: string[];
  }> = [];

  for (const repo of repos) {
    const res = queryRepoGraph(repo.id, { query: q || undefined, limit: perRepo });
    for (const node of res.nodes) {
      results.push({
        repoId: repo.id,
        repoFullName: repo.fullName,
        ...node,
      });
    }
  }

  // Rank exact/prefix label matches first, then by connection degree.
  const lowerQ = q.toLowerCase();
  results.sort((a, b) => {
    if (lowerQ) {
      const aExact = a.label.toLowerCase() === lowerQ ? 2 : a.label.toLowerCase().startsWith(lowerQ) ? 1 : 0;
      const bExact = b.label.toLowerCase() === lowerQ ? 2 : b.label.toLowerCase().startsWith(lowerQ) ? 1 : 0;
      if (aExact !== bExact) return bExact - aExact;
    }
    return b.degree - a.degree;
  });

  return NextResponse.json({
    query: q,
    totalRepos: repos.length,
    results: results.slice(0, limit),
  });
}
