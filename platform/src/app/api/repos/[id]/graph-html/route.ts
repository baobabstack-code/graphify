import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { readRepoGraphHtml } from "@/lib/repo-artifacts";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const repo = await db.repository.findFirst({
    where: { id, userId: session.user.id },
    select: { id: true },
  });
  if (!repo) {
    return NextResponse.json({ error: "Repository not found" }, { status: 404 });
  }

  const html = readRepoGraphHtml(repo.id);
  if (!html) {
    return NextResponse.json(
      { error: "Interactive graph HTML was not generated for this repository." },
      { status: 404 },
    );
  }

  return new NextResponse(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, max-age=60",
    },
  });
}
