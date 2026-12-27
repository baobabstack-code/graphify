import "server-only";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const SAFE_ID = /^[A-Za-z0-9_-]+$/;

function getDataDir(): string {
  return process.env.DATA_DIR || "/data";
}

export function getRepoArtifactDir(repoId: string): string | null {
  if (!SAFE_ID.test(repoId)) return null;
  const dir = path.join(getDataDir(), "repos", repoId);
  return existsSync(dir) ? dir : null;
}

export interface WikiPage {
  slug: string;
  title: string;
  content: string;
}

export function readRepoWiki(repoId: string): {
  report: string | null;
  pages: WikiPage[];
} {
  const dir = getRepoArtifactDir(repoId);
  if (!dir) return { report: null, pages: [] };

  const reportPath = path.join(dir, "GRAPH_REPORT.md");
  const report = existsSync(reportPath)
    ? readFileSync(reportPath, "utf8")
    : null;

  const wikiDir = path.join(dir, "wiki");
  const pages: WikiPage[] = [];
  if (existsSync(wikiDir)) {
    try {
      const files = readdirSync(wikiDir)
        .filter((f) => f.endsWith(".md"))
        .sort();
      for (const file of files.slice(0, 100)) {
        const full = path.join(wikiDir, file);
        const content = readFileSync(full, "utf8");
        const headingMatch = content.match(/^#\s+(.+)$/m);
        const slug = file.replace(/\.md$/, "");
        pages.push({
          slug,
          title: headingMatch ? headingMatch[1].trim() : slug,
          content,
        });
      }
    } catch {
      // Ignore unreadable wiki dir
    }
  }

  return { report, pages };
}

export function readRepoGraphHtml(repoId: string): string | null {
  const dir = getRepoArtifactDir(repoId);
  if (!dir) return null;
  const htmlPath = path.join(dir, "graph.html");
  if (!existsSync(htmlPath)) return null;
  return readFileSync(htmlPath, "utf8");
}

export function hasRepoGraphHtml(repoId: string): boolean {
  const dir = getRepoArtifactDir(repoId);
  if (!dir) return false;
  return existsSync(path.join(dir, "graph.html"));
}

export interface GraphNodeSummary {
  id: string;
  label: string;
  sourceFile: string;
  community: number | null;
  degree: number;
  neighbors: string[];
}

export interface CommunitySummary {
  id: number;
  count: number;
  sampleLabels: string[];
}

interface RawGraphNode {
  id?: string | number;
  label?: string;
  name?: string;
  source_file?: string;
  file?: string;
  community?: number | null;
}

interface RawGraphLink {
  source?: string | number | { id?: string | number };
  target?: string | number | { id?: string | number };
  relation?: string;
}

interface ParsedGraphCacheEntry {
  mtimeMs: number;
  nodes: GraphNodeSummary[];
  communities: CommunitySummary[];
  totalNodes: number;
  totalEdges: number;
}

const graphCache = new Map<string, ParsedGraphCacheEntry>();

function linkEndpoint(val: RawGraphLink["source"]): string {
  if (val == null) return "";
  if (typeof val === "object") return String(val.id ?? "");
  return String(val);
}

function loadParsedGraph(repoId: string): ParsedGraphCacheEntry | null {
  const dir = getRepoArtifactDir(repoId);
  if (!dir) return null;
  const graphPath = path.join(dir, "graph.json");
  if (!existsSync(graphPath)) return null;

  const stat = statSync(graphPath);
  const cached = graphCache.get(repoId);
  if (cached && cached.mtimeMs === stat.mtimeMs) {
    return cached;
  }

  const raw = JSON.parse(readFileSync(graphPath, "utf8")) as {
    nodes?: RawGraphNode[];
    links?: RawGraphLink[];
    edges?: RawGraphLink[];
  };

  const rawNodes = Array.isArray(raw.nodes) ? raw.nodes : [];
  const rawLinks = Array.isArray(raw.links)
    ? raw.links
    : Array.isArray(raw.edges)
      ? raw.edges
      : [];

  const degreeMap = new Map<string, number>();
  const neighborMap = new Map<string, string[]>();
  const labelById = new Map<string, string>();

  for (const n of rawNodes) {
    const id = String(n.id ?? "");
    if (!id) continue;
    labelById.set(id, String(n.label || n.name || id));
  }

  for (const link of rawLinks) {
    const s = linkEndpoint(link.source);
    const t = linkEndpoint(link.target);
    if (!s || !t) continue;
    degreeMap.set(s, (degreeMap.get(s) ?? 0) + 1);
    degreeMap.set(t, (degreeMap.get(t) ?? 0) + 1);

    const sNeighbors = neighborMap.get(s) ?? [];
    if (sNeighbors.length < 8) {
      sNeighbors.push(labelById.get(t) || t);
      neighborMap.set(s, sNeighbors);
    }
    const tNeighbors = neighborMap.get(t) ?? [];
    if (tNeighbors.length < 8) {
      tNeighbors.push(labelById.get(s) || s);
      neighborMap.set(t, tNeighbors);
    }
  }

  const commMap = new Map<number, { count: number; samples: string[] }>();
  const nodes: GraphNodeSummary[] = [];

  for (const n of rawNodes) {
    const id = String(n.id ?? "");
    if (!id) continue;
    const label = String(n.label || n.name || id);
    const sourceFile = String(n.source_file || n.file || "");
    const community =
      typeof n.community === "number" ? n.community : null;
    const degree = degreeMap.get(id) ?? 0;

    nodes.push({
      id,
      label,
      sourceFile,
      community,
      degree,
      neighbors: neighborMap.get(id) ?? [],
    });

    if (community !== null) {
      const entry = commMap.get(community) ?? { count: 0, samples: [] };
      entry.count += 1;
      if (entry.samples.length < 4 && label) {
        entry.samples.push(label);
      }
      commMap.set(community, entry);
    }
  }

  // Sort nodes by degree descending so high-centrality "god nodes" appear first.
  nodes.sort((a, b) => b.degree - a.degree);

  const communities: CommunitySummary[] = Array.from(commMap.entries())
    .map(([id, info]) => ({
      id,
      count: info.count,
      sampleLabels: info.samples,
    }))
    .sort((a, b) => b.count - a.count);

  const entry: ParsedGraphCacheEntry = {
    mtimeMs: stat.mtimeMs,
    nodes,
    communities,
    totalNodes: nodes.length,
    totalEdges: rawLinks.length,
  };

  // Keep cache bounded to 4 repos in memory.
  if (graphCache.size >= 4) {
    const firstKey = graphCache.keys().next().value;
    if (firstKey) graphCache.delete(firstKey);
  }
  graphCache.set(repoId, entry);
  return entry;
}

export function queryRepoGraph(
  repoId: string,
  options: { query?: string; community?: number | null; limit?: number } = {},
) {
  const parsed = loadParsedGraph(repoId);
  if (!parsed) {
    return {
      totalNodes: 0,
      totalEdges: 0,
      totalCommunities: 0,
      communities: [] as CommunitySummary[],
      nodes: [] as GraphNodeSummary[],
    };
  }

  const q = (options.query ?? "").trim().toLowerCase();
  const comm = options.community ?? null;
  const limit = Math.min(200, Math.max(1, options.limit ?? 60));

  const matched: GraphNodeSummary[] = [];
  for (const node of parsed.nodes) {
    if (comm !== null && node.community !== comm) continue;
    if (
      q &&
      !node.label.toLowerCase().includes(q) &&
      !node.sourceFile.toLowerCase().includes(q) &&
      !node.id.toLowerCase().includes(q)
    ) {
      continue;
    }
    matched.push(node);
    if (matched.length >= limit) break;
  }

  return {
    totalNodes: parsed.totalNodes,
    totalEdges: parsed.totalEdges,
    totalCommunities: parsed.communities.length,
    communities: parsed.communities.slice(0, 40),
    nodes: matched,
  };
}

export function buildGraphContextForQuestion(
  repoId: string,
  question: string,
): { contextText: string; matchedNodes: GraphNodeSummary[] } {
  const parsed = loadParsedGraph(repoId);
  const { report } = readRepoWiki(repoId);

  const tokens = question
    .toLowerCase()
    .split(/[^a-z0-9_.-]+/)
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));

  let matchedNodes: GraphNodeSummary[] = [];
  if (parsed) {
    if (tokens.length > 0) {
      const scored: Array<{ node: GraphNodeSummary; score: number }> = [];
      for (const node of parsed.nodes) {
        const hay = `${node.label} ${node.sourceFile} ${node.id}`.toLowerCase();
        let score = 0;
        for (const tok of tokens) {
          if (hay.includes(tok)) score += 10;
        }
        if (score > 0) {
          scored.push({ node, score: score + Math.min(5, node.degree / 20) });
        }
      }
      scored.sort((a, b) => b.score - a.score);
      matchedNodes = scored.slice(0, 25).map((s) => s.node);
    }
    if (matchedNodes.length === 0) {
      matchedNodes = parsed.nodes.slice(0, 20);
    }
  }

  const lines: string[] = [];
  if (parsed) {
    lines.push(
      `Knowledge Graph Stats: ${parsed.totalNodes} nodes, ${parsed.totalEdges} edges, ${parsed.communities.length} communities.`,
    );
  }
  if (matchedNodes.length > 0) {
    lines.push("\nRelevant Code Graph Nodes:");
    for (const n of matchedNodes) {
      const neighbors =
        n.neighbors.length > 0 ? ` | connected: ${n.neighbors.slice(0, 5).join(", ")}` : "";
      lines.push(
        `- ${n.label} (${n.sourceFile || n.id}, community ${n.community ?? "?"}, degree ${n.degree})${neighbors}`,
      );
    }
  }
  if (report) {
    lines.push("\nArchitecture Report Excerpt:\n" + report.slice(0, 3500));
  }

  return {
    contextText: lines.join("\n"),
    matchedNodes,
  };
}

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "what", "how", "where",
  "does", "work", "about", "into", "your", "have", "are", "was", "were", "can",
  "could", "would", "should", "explain", "show", "tell", "repo", "codebase",
]);
