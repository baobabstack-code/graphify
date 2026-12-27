"use client";

import { useEffect, useState } from "react";

interface RepoOption {
  id: string;
  fullName: string;
  nodeCount: number;
  edgeCount: number;
  communityCount: number;
  hasGraphHtml: boolean;
}

interface GraphNode {
  id: string;
  label: string;
  sourceFile: string;
  community: number | null;
  degree: number;
  neighbors: string[];
}

interface Community {
  id: number;
  count: number;
  sampleLabels: string[];
}

export function GraphExplorer({
  repos,
  initialRepoId,
  initialCommunity,
}: {
  repos: RepoOption[];
  initialRepoId: string;
  initialCommunity: number | null;
}) {
  const [repoId, setRepoId] = useState(initialRepoId);
  const [tab, setTab] = useState<"explorer" | "visual">(
    repos.find((r) => r.id === initialRepoId)?.hasGraphHtml &&
      initialCommunity === null
      ? "visual"
      : "explorer",
  );
  const [query, setQuery] = useState("");
  const [community, setCommunity] = useState<number | null>(initialCommunity);
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [communities, setCommunities] = useState<Community[]>([]);
  const [loading, setLoading] = useState(false);

  const activeRepo = repos.find((r) => r.id === repoId) ?? repos[0];

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ limit: "60" });
        if (query.trim()) params.set("q", query.trim());
        if (community !== null) params.set("community", String(community));
        const res = await fetch(`/api/repos/${repoId}/graph?${params.toString()}`);
        if (!res.ok) return;
        const data = (await res.json()) as {
          nodes: GraphNode[];
          communities: Community[];
        };
        if (!cancelled) {
          setNodes(data.nodes ?? []);
          setCommunities(data.communities ?? []);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [repoId, query, community]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {repos.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => {
                setRepoId(r.id);
                setCommunity(null);
              }}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                r.id === repoId
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                  : "border-white/10 bg-white/[0.02] text-zinc-400 hover:text-white"
              }`}
            >
              {r.fullName}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("explorer")}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
              tab === "explorer"
                ? "bg-white/15 text-white"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            Node Explorer
          </button>
          {activeRepo?.hasGraphHtml && (
            <>
              <button
                type="button"
                onClick={() => setTab("visual")}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  tab === "visual"
                    ? "bg-white/15 text-white"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Interactive Map
              </button>
              <a
                href={`/api/repos/${repoId}/graph-html`}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-zinc-300 hover:bg-white/5"
              >
                Fullscreen ↗
              </a>
            </>
          )}
        </div>
      </div>

      {tab === "visual" && activeRepo?.hasGraphHtml ? (
        <div className="overflow-hidden rounded-xl border border-white/10 bg-black">
          <iframe
            key={repoId}
            src={`/api/repos/${repoId}/graph-html`}
            title={`${activeRepo.fullName} interactive graph`}
            className="h-[72vh] w-full border-0"
          />
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-4">
          {/* Communities filter */}
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 lg:col-span-1">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Communities
              </h2>
              {community !== null && (
                <button
                  type="button"
                  onClick={() => setCommunity(null)}
                  className="text-[11px] text-emerald-400 hover:underline cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="mt-3 max-h-[60vh] space-y-1.5 overflow-y-auto pr-1">
              {communities.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCommunity(community === c.id ? null : c.id)}
                  className={`w-full rounded-lg border p-2 text-left text-xs cursor-pointer ${
                    community === c.id
                      ? "border-emerald-500/50 bg-emerald-500/15 text-white"
                      : "border-white/5 bg-white/[0.02] text-zinc-300 hover:border-white/15"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium">Community #{c.id}</span>
                    <span className="text-emerald-400">{c.count}</span>
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-zinc-500">
                    {c.sampleLabels.join(", ")}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Searchable nodes list */}
          <div className="space-y-3 lg:col-span-3">
            <div className="flex items-center gap-3">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search symbols, functions, classes, or file paths…"
                className="w-full rounded-lg border border-white/10 bg-black/40 px-3.5 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-emerald-500/50 focus:outline-none"
              />
              <span className="shrink-0 text-xs text-zinc-500">
                {loading ? "Searching…" : `${nodes.length} shown`}
              </span>
            </div>

            <div className="space-y-2">
              {nodes.map((n) => (
                <div
                  key={n.id}
                  className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-white">{n.label}</span>
                    <div className="flex items-center gap-2 text-[11px]">
                      {n.community !== null && (
                        <span className="rounded bg-white/5 px-2 py-0.5 text-zinc-300">
                          Community #{n.community}
                        </span>
                      )}
                      <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
                        {n.degree} edges
                      </span>
                    </div>
                  </div>
                  {n.sourceFile && (
                    <div className="mt-1 font-mono text-[11px] text-zinc-400">
                      {n.sourceFile}
                    </div>
                  )}
                  {n.neighbors.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {n.neighbors.map((nb, idx) => (
                        <button
                          key={`${n.id}-nb-${idx}`}
                          type="button"
                          onClick={() => setQuery(nb)}
                          className="rounded bg-white/5 px-2 py-0.5 text-[11px] text-zinc-300 hover:bg-white/10 cursor-pointer"
                        >
                          → {nb}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {!loading && nodes.length === 0 && (
                <div className="rounded-xl border border-white/10 bg-white/[0.02] p-6 text-center text-sm text-zinc-500">
                  No nodes matched your filter.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
