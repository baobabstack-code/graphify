import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { hasRepoGraphHtml, queryRepoGraph } from "@/lib/repo-artifacts";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const repo = await db.repository.findFirst({
    where: { id, userId: session.user.id },
    select: { id: true, fullName: true },
  });
  if (!repo) {
    return NextResponse.json({ error: "Repository not found" }, { status: 404 });
  }

  const { searchParams } = new URL(req.url);
  const query = searchParams.get("q") ?? "";
  const commRaw = searchParams.get("community");
  const community =
    commRaw !== null && commRaw !== "" && !Number.isNaN(Number(commRaw))
      ? Number(commRaw)
      : null;
  const limit = Number(searchParams.get("limit") ?? "60");

  const data = queryRepoGraph(repo.id, { query, community, limit });
  return NextResponse.json({
    ...data,
    hasGraphHtml: hasRepoGraphHtml(repo.id),
  });
}
