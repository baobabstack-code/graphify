"use client";

import Link from "next/link";
import { useState } from "react";

export interface SearchHit {
  repoId: string;
  repoFullName: string;
  id: string;
  label: string;
  sourceFile: string;
  community: number | null;
  degree: number;
  neighbors: string[];
}

export function SearchClient({
  totalRepos,
  initialResults,
}: {
  totalRepos: number;
  initialResults: SearchHit[];
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchHit[]>(initialResults);
  const [loading, setLoading] = useState(false);
  const [searchedQuery, setSearchedQuery] = useState("");

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      params.set("limit", "60");
      const res = await fetch(`/api/search?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { results?: SearchHit[] };
        setResults(data.results ?? []);
        setSearchedQuery(query.trim());
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <form onSubmit={handleSearch} className="flex flex-wrap gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search symbols, functions, classes, or file paths across ${totalRepos} ${totalRepos === 1 ? "repo" : "repos"}…`}
          className="min-w-[240px] flex-1 rounded-lg border border-white/10 bg-white/5 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-medium text-black hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
        >
          {loading ? "Searching…" : "Search"}
        </button>
      </form>

      <div className="flex items-center justify-between text-xs text-zinc-400">
        <span>
          {searchedQuery
            ? `${results.length} matching symbols for "${searchedQuery}"`
            : `Top ${results.length} most-connected symbols across ${totalRepos} ${totalRepos === 1 ? "repository" : "repositories"}`}
        </span>
      </div>

      {results.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/15 bg-zinc-950/50 p-8 text-center text-sm text-zinc-400">
          No symbols found matching &ldquo;{searchedQuery}&rdquo;.
        </div>
      ) : (
        <div className="divide-y divide-white/5 rounded-xl border border-white/10 bg-zinc-950/60">
          {results.map((hit, i) => (
            <div key={`${hit.repoId}-${hit.id}-${i}`} className="flex flex-wrap items-start justify-between gap-3 p-4">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] text-emerald-300 ring-1 ring-emerald-500/25">
                    {hit.repoFullName}
                  </span>
                  <span className="font-medium text-white">{hit.label}</span>
                  <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[11px] text-zinc-400">
                    {hit.degree} links
                  </span>
                </div>
                {hit.sourceFile && (
                  <p className="truncate font-mono text-xs text-zinc-400">{hit.sourceFile}</p>
                )}
                {hit.neighbors.length > 0 && (
                  <p className="text-xs text-zinc-500">
                    Connected: {hit.neighbors.slice(0, 5).join(", ")}
                  </p>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-2 text-xs">
                <Link
                  href={`/dashboard/graph?repo=${hit.repoId}`}
                  className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-zinc-300 hover:bg-white/10 hover:text-white"
                >
                  Graph
                </Link>
                <Link
                  href={`/dashboard/wiki?repo=${hit.repoId}`}
                  className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-zinc-300 hover:bg-white/10 hover:text-white"
                >
                  Wiki
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
