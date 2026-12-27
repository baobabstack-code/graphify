import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { verifyGitHubWebhookSignature } from "@/lib/github-app";

// Receives GitHub App webhooks (push -> queue re-index, installation deleted -> unlink).
export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-hub-signature-256");
  if (!(await verifyGitHubWebhookSignature(rawBody, signature))) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  const event = request.headers.get("x-github-event");
  if (event === "ping") {
    return NextResponse.json({ ok: true });
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (event === "installation" && payload.action === "deleted") {
    const inst = payload.installation as { id?: number } | undefined;
    if (inst?.id) {
      await db.gitHubInstallation.deleteMany({
        where: { installationId: BigInt(inst.id) },
      });
    }
    return NextResponse.json({ ok: true });
  }

  if (event === "push") {
    const repo = payload.repository as { full_name?: string } | undefined;
    const ref = typeof payload.ref === "string" ? payload.ref : "";
    const after = typeof payload.after === "string" ? payload.after : null;
    if (!repo?.full_name || !ref.startsWith("refs/heads/")) {
      return NextResponse.json({ ok: true, skipped: true });
    }
    const branch = ref.slice("refs/heads/".length);

    const matching = await db.repository.findMany({
      where: {
        fullName: { equals: repo.full_name, mode: "insensitive" },
        defaultBranch: branch,
      },
      select: { id: true },
    });

    for (const r of matching) {
      await db.$transaction([
        db.repository.update({
          where: { id: r.id },
          data: { status: "QUEUED", lastError: null },
        }),
        db.indexJob.create({
          data: {
            repositoryId: r.id,
            status: "QUEUED",
            trigger: "webhook",
            commitSha: after,
          },
        }),
      ]);
    }

    return NextResponse.json({ ok: true, queued: matching.length });
  }

  return NextResponse.json({ ok: true, ignored: event });
}
