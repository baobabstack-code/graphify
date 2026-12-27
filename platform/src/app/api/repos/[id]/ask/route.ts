import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { buildGraphContextForQuestion } from "@/lib/repo-artifacts";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export async function POST(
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
    select: { id: true, fullName: true, defaultBranch: true },
  });
  if (!repo) {
    return NextResponse.json({ error: "Repository not found" }, { status: 404 });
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

  const { contextText, matchedNodes } = buildGraphContextForQuestion(
    repo.id,
    question,
  );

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
        `LiteLLM API key is not configured yet, so here are the top matching nodes from **${repo.fullName}**:\n\n` +
        matchedNodes
          .slice(0, 10)
          .map(
            (n) =>
              `- **${n.label}** (${n.sourceFile || n.id}, community ${n.community ?? "?"}, degree ${n.degree})`,
          )
          .join("\n"),
      sources: matchedNodes.slice(0, 10),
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
              `You are Baobab Code Map, an architectural assistant answering questions about the repository "${repo.fullName}" (branch: ${repo.defaultBranch}). ` +
              `Ground your answer in the knowledge graph nodes, file paths, communities, and architecture report provided below. Be concise, concrete, and cite exact file paths and symbols when relevant.\n\n` +
              contextText,
          },
          ...history,
          { role: "user", content: question },
        ],
      }),
    });

    if (!llmRes.ok) {
      const errText = await llmRes.text().catch(() => "");
      return NextResponse.json(
        {
          error: `LLM request failed (${llmRes.status}): ${errText.slice(0, 200)}`,
          sources: matchedNodes.slice(0, 10),
        },
        { status: 502 },
      );
    }

    const data = (await llmRes.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const answer =
      data.choices?.[0]?.message?.content?.trim() ||
      "No answer returned by the model.";

    return NextResponse.json({
      answer,
      sources: matchedNodes.slice(0, 10),
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to reach LiteLLM proxy",
        sources: matchedNodes.slice(0, 10),
      },
      { status: 502 },
    );
  }
}
