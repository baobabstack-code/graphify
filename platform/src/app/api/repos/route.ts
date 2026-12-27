import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const repos = await db.repository.findMany({
    where: { userId: session.user.id },
    orderBy: { updatedAt: "desc" },
    include: {
      jobs: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          id: true,
          status: true,
          trigger: true,
          commitSha: true,
          startedAt: true,
          finishedAt: true,
          error: true,
          createdAt: true,
        },
      },
    },
  });

  // Serialize BigInt fields cleanly for JSON.
  return NextResponse.json({
    repositories: repos.map((r) => ({
      id: r.id,
      owner: r.owner,
      name: r.name,
      fullName: r.fullName,
      defaultBranch: r.defaultBranch,
      isPrivate: r.isPrivate,
      status: r.status,
      lastCommitSha: r.lastCommitSha,
      lastIndexedAt: r.lastIndexedAt,
      lastError: r.lastError,
      nodeCount: r.nodeCount,
      edgeCount: r.edgeCount,
      communityCount: r.communityCount,
      latestJob: r.jobs[0] ?? null,
    })),
  });
}
