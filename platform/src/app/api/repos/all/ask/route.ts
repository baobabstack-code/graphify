import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { buildGraphContextForQuestion, type GraphNodeSummary } from "@/lib/repo-artifacts";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const repos = await db.repository.findMany({
    where: { userId: session.user.id, status: "READY" },
    orderBy: { lastIndexedAt: "desc" },
    select: { id: true, fullName: true, defaultBranch: true },
    take: 10,
  });

  if (repos.length === 0) {
    return NextResponse.json({ error: "No indexed repositories found" }, { status: 404 });
  }

  let body: { question?: string; history?: ChatMessage[] };
  try {
    body = (await req.json()) as { question?: string; history?: ChatMessage[] };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const question = (body.question ?? "").trim();
  if (!question) {
    return NextResponse.json({ error: "Question is required" }, { status: 400 });
  }

  const contextSections: string[] = [];
  const allSources: Array<GraphNodeSummary & { repoFullName?: string }> = [];

  for (const repo of repos) {
    const { contextText, matchedNodes } = buildGraphContextForQuestion(repo.id, question);
    contextSections.push(`=== Repository: ${repo.fullName} (${repo.defaultBranch}) ===\n${contextText.slice(0, 2200)}`);
    for (const n of matchedNodes.slice(0, 5)) {
      allSources.push({
        ...n,
        label: `[${repo.fullName}] ${n.label}`,
      });
    }
  }

  const combinedContext = contextSections.join("\n\n").slice(0, 14000);
  const topSources = allSources.slice(0, 12);

  const baseUrl = (
    process.env.LITELLM_BASE_URL || "https://litellm.baobabstack.duckdns.org/v1"
  ).replace(/\/+$/, "");
  const apiKey = process.env.LITELLM_API_KEY || "";
  const model = process.env.LITELLM_MODEL || "deepseek-flash";

  const history = Array.isArray(body.history)
    ? body.history
        .filter(
          (m): m is ChatMessage =>
            (m.role === "user" || m.role === "assistant") &&
            typeof m.content === "string",
        )
        .slice(-6)
    : [];

  if (!apiKey) {
    return NextResponse.json({
      answer:
        `LiteLLM API key is not configured yet, so here are the top matching nodes across your **${repos.length} repositories**:\n\n` +
        topSources
          .map(
            (n) =>
              `- **${n.label}** (${n.sourceFile || n.id}, community ${n.community ?? "?"}, degree ${n.degree})`,
          )
          .join("\n"),
      sources: topSources,
    });
  }

  try {
    const llmRes = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          {
            role: "system",
            content:
              `You are Baobab Code Map, an architectural assistant answering questions across ${repos.length} repositories (${repos.map((r) => r.fullName).join(", ")}). ` +
              `Ground your answer in the knowledge graph nodes, file paths, and architecture reports below. Cite exact repository names, file paths, and symbols.\n\n` +
              combinedContext,
          },
          ...history,
          { role: "user", content: question },
        ],
      }),
    });

    if (!llmRes.ok) {
      const errText = await llmRes.text().catch(() => "");
      return NextResponse.json(
        { error: `LLM request failed (${llmRes.status}): ${errText.slice(0, 200)}`, sources: topSources },
        { status: 502 },
      );
    }

    const data = (await llmRes.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const answer = data.choices?.[0]?.message?.content?.trim() || "No answer returned by the model.";
    return NextResponse.json({ answer, sources: topSources });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to reach LiteLLM proxy", sources: topSources },
      { status: 502 },
    );
  }
}
