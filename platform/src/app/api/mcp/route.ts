import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { authenticateApiKey } from "@/lib/mcp-auth";
import { queryRepoGraph, readRepoWiki } from "@/lib/repo-artifacts";

const PROTOCOL_VERSION = "2025-03-26";

const TOOLS = [
  {
    name: "list_repositories",
    description: "List all indexed repositories belonging to the authenticated user.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "search_symbols",
    description:
      "Search functions, classes, files, and symbols across one repository or all of the user's indexed repositories.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Symbol name, file path, or keyword to search for." },
        repo: {
          type: "string",
          description: "Optional repository fullName (owner/name) or ID. Omit to search across all indexed repos.",
        },
        limit: { type: "number", description: "Maximum number of results (default 25, max 100)." },
      },
      required: ["query"],
    },
  },
  {
    name: "explain_symbol",
    description:
      "Return details and connected callers/dependencies for a matching symbol in a repository.",
    inputSchema: {
      type: "object",
      properties: {
        repo: { type: "string", description: "Repository fullName (owner/name) or ID." },
        symbol: { type: "string", description: "Symbol name or ID to inspect." },
      },
      required: ["repo", "symbol"],
    },
  },
  {
    name: "get_architecture_report",
    description: "Read the generated Graphify architecture report (GRAPH_REPORT.md) for a repository.",
    inputSchema: {
      type: "object",
      properties: {
        repo: { type: "string", description: "Repository fullName (owner/name) or ID." },
      },
      required: ["repo"],
    },
  },
  {
    name: "list_wiki_pages",
    description: "List generated wiki article slugs and titles for a repository.",
    inputSchema: {
      type: "object",
      properties: {
        repo: { type: "string", description: "Repository fullName (owner/name) or ID." },
      },
      required: ["repo"],
    },
  },
  {
    name: "read_wiki_page",
    description: "Read the markdown content of a generated wiki page by slug.",
    inputSchema: {
      type: "object",
      properties: {
        repo: { type: "string", description: "Repository fullName (owner/name) or ID." },
        slug: { type: "string", description: "Wiki page slug (e.g. 'index' or 'Community_0')." },
      },
      required: ["repo", "slug"],
    },
  },
];

type JsonRpcRequest = {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
};

function rpcResult(id: string | number | null | undefined, result: unknown) {
  return NextResponse.json({ jsonrpc: "2.0", id: id ?? null, result });
}

function rpcError(id: string | number | null | undefined, code: number, message: string, status = 200) {
  return NextResponse.json({ jsonrpc: "2.0", id: id ?? null, error: { code, message } }, { status });
}

function textResult(id: string | number | null | undefined, text: string, isError = false) {
  return rpcResult(id, { content: [{ type: "text", text }], ...(isError ? { isError: true } : {}) });
}

async function resolveUserRepos(userId: string) {
  return db.repository.findMany({
    where: { userId, status: "READY" },
    orderBy: { lastIndexedAt: "desc" },
    select: {
      id: true,
      fullName: true,
      defaultBranch: true,
      nodeCount: true,
      edgeCount: true,
      communityCount: true,
      lastCommitSha: true,
      lastIndexedAt: true,
    },
  });
}

function findRepo<T extends { id: string; fullName: string }>(repos: T[], ref: string): T | undefined {
  const norm = ref.trim().toLowerCase();
  return repos.find((r) => r.id === ref || r.fullName.toLowerCase() === norm);
}

export async function GET(req: Request) {
  const authed = await authenticateApiKey(req);
  if (!authed) {
    return NextResponse.json(
      { error: "Unauthorized. Provide your API key via Authorization: Bearer <key> or x-api-key header." },
      { status: 401 },
    );
  }
  return NextResponse.json({
    ok: true,
    server: "baobab-code-map",
    protocolVersion: PROTOCOL_VERSION,
    transport: "streamable-http",
    tools: TOOLS.map((t) => t.name),
  });
}

export async function POST(req: Request) {
  const authed = await authenticateApiKey(req);
  if (!authed) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32001, message: "Unauthorized: invalid or revoked API key" },
      },
      { status: 401 },
    );
  }

  let body: JsonRpcRequest;
  try {
    body = (await req.json()) as JsonRpcRequest;
  } catch {
    return rpcError(null, -32700, "Parse error: invalid JSON", 400);
  }

  const { id, method, params } = body;
  if (!method) {
    return rpcError(id, -32600, "Invalid Request: missing method", 400);
  }

  if (method === "notifications/initialized" || method.startsWith("notifications/")) {
    return new NextResponse(null, { status: 202 });
  }

  if (method === "ping") {
    return rpcResult(id, {});
  }

  if (method === "initialize") {
    return rpcResult(id, {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "baobab-code-map", version: "1.0.0" },
    });
  }

  if (method === "tools/list") {
    return rpcResult(id, { tools: TOOLS });
  }

  if (method === "tools/call") {
    const toolName = typeof params?.name === "string" ? params.name : "";
    const args = (params?.arguments ?? {}) as Record<string, unknown>;
    const repos = await resolveUserRepos(authed.userId);

    if (toolName === "list_repositories") {
      if (repos.length === 0) {
        return textResult(id, "No indexed repositories found for this account yet.");
      }
      const lines = repos.map(
        (r) =>
          `- ${r.fullName} (branch: ${r.defaultBranch}, id: ${r.id}, ${r.nodeCount} nodes, ${r.edgeCount} edges, ${r.communityCount} communities, commit: ${r.lastCommitSha?.slice(0, 7) ?? "n/a"})`,
      );
      return textResult(id, lines.join("\n"));
    }

    if (toolName === "search_symbols") {
      const q = String(args.query ?? "").trim();
      if (!q) return textResult(id, "Parameter 'query' is required.", true);
      const limit = Math.min(100, Math.max(1, Number(args.limit ?? 25)));
      const repoRef = typeof args.repo === "string" ? args.repo.trim() : "";

      const targets = repoRef ? repos.filter((r) => r.id === repoRef || r.fullName.toLowerCase() === repoRef.toLowerCase()) : repos;
      if (targets.length === 0) {
        return textResult(id, repoRef ? `Repository '${repoRef}' not found or not ready.` : "No indexed repositories found.", true);
      }

      const hits: string[] = [];
      const perRepo = Math.max(5, Math.ceil(limit / targets.length));
      for (const r of targets) {
        const res = queryRepoGraph(r.id, { query: q, limit: perRepo });
        for (const n of res.nodes) {
          const conn = n.neighbors.length > 0 ? ` | connected: ${n.neighbors.slice(0, 4).join(", ")}` : "";
          hits.push(`[${r.fullName}] ${n.label} (${n.sourceFile || n.id}, community ${n.community ?? "?"}, degree ${n.degree})${conn}`);
          if (hits.length >= limit) break;
        }
        if (hits.length >= limit) break;
      }

      if (hits.length === 0) {
        return textResult(id, `No symbols matching "${q}".`);
      }
      return textResult(id, hits.join("\n"));
    }

    if (toolName === "explain_symbol") {
      const repoRef = String(args.repo ?? "").trim();
      const symbol = String(args.symbol ?? "").trim();
      if (!repoRef || !symbol) return textResult(id, "Parameters 'repo' and 'symbol' are required.", true);
      const repo = findRepo(repos, repoRef);
      if (!repo) return textResult(id, `Repository '${repoRef}' not found or not ready.`, true);

      const res = queryRepoGraph(repo.id, { query: symbol, limit: 5 });
      if (res.nodes.length === 0) {
        return textResult(id, `Symbol '${symbol}' not found in ${repo.fullName}.`);
      }
      const lines = res.nodes.map(
        (n) =>
          `## ${n.label}\n- Repository: ${repo.fullName}\n- File: ${n.sourceFile || n.id}\n- Community: ${n.community ?? "n/a"}\n- Connections (degree): ${n.degree}\n- Neighbors: ${n.neighbors.length > 0 ? n.neighbors.join(", ") : "none"}`,
      );
      return textResult(id, lines.join("\n\n"));
    }

    if (toolName === "get_architecture_report") {
      const repoRef = String(args.repo ?? "").trim();
      const repo = findRepo(repos, repoRef);
      if (!repo) return textResult(id, `Repository '${repoRef}' not found or not ready.`, true);
      const { report } = readRepoWiki(repo.id);
      if (!report) return textResult(id, `No architecture report found for ${repo.fullName}.`);
      return textResult(id, report.slice(0, 16000));
    }

    if (toolName === "list_wiki_pages") {
      const repoRef = String(args.repo ?? "").trim();
      const repo = findRepo(repos, repoRef);
      if (!repo) return textResult(id, `Repository '${repoRef}' not found or not ready.`, true);
      const { pages } = readRepoWiki(repo.id);
      if (pages.length === 0) return textResult(id, `No wiki pages found for ${repo.fullName}.`);
      return textResult(id, pages.map((p) => `- ${p.slug}: ${p.title}`).join("\n"));
    }

    if (toolName === "read_wiki_page") {
      const repoRef = String(args.repo ?? "").trim();
      const slug = String(args.slug ?? "").trim().replace(/\.md$/i, "");
      const repo = findRepo(repos, repoRef);
      if (!repo) return textResult(id, `Repository '${repoRef}' not found or not ready.`, true);
      const { pages } = readRepoWiki(repo.id);
      const page = pages.find((p) => p.slug === slug);
      if (!page) return textResult(id, `Wiki page '${slug}' not found in ${repo.fullName}.`, true);
      return textResult(id, page.content.slice(0, 16000));
    }

    return rpcError(id, -32602, `Unknown tool: ${toolName}`);
  }

  return rpcError(id, -32601, `Method not found: ${method}`);
}
