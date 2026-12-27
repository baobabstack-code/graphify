"use client";

import { useActionState, useEffect, useState } from "react";
import {
  addPublicRepoAction,
  deleteRepoAction,
  reindexRepoAction,
} from "@/app/actions/repos";
import { Notice, SubmitButton } from "@/components/form";

export type RepoView = {
  id: string;
  owner: string;
  name: string;
  fullName: string;
  defaultBranch: string;
  isPrivate: boolean;
  status: "PENDING" | "QUEUED" | "INDEXING" | "READY" | "FAILED";
  lastCommitSha: string | null;
  lastIndexedAt: string | null;
  lastError: string | null;
  nodeCount: number;
  edgeCount: number;
  communityCount: number;
};

const STATUS_STYLE: Record<RepoView["status"], string> = {
  PENDING: "bg-zinc-500/15 text-zinc-300 ring-zinc-500/30",
  QUEUED: "bg-amber-500/15 text-amber-300 ring-amber-500/30",
  INDEXING: "bg-blue-500/15 text-blue-300 ring-blue-500/30",
  READY: "bg-green-500/15 text-green-300 ring-green-500/30",
  FAILED: "bg-red-500/15 text-red-300 ring-red-500/30",
};

const STATUS_LABEL: Record<RepoView["status"], string> = {
  PENDING: "Pending",
  QUEUED: "Queued",
  INDEXING: "Indexing…",
  READY: "Ready",
  FAILED: "Failed",
};

export function AddPublicRepoForm() {
  const [state, action] = useActionState(addPublicRepoAction, undefined);
  return (
    <form action={action} className="space-y-3">
      <Notice error={state?.error} message={state?.message} />
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          name="repo"
          required
          placeholder="owner/repo or https://github.com/owner/repo"
          className="flex-1 rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-sm outline-none ring-green-500/40 placeholder:text-zinc-500 focus:border-green-500/60 focus:ring-2"
        />
        <input
          name="branch"
          placeholder="Branch (optional)"
          className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-sm outline-none ring-green-500/40 placeholder:text-zinc-500 focus:border-green-500/60 focus:ring-2 sm:w-40"
        />
        <div className="sm:w-36">
          <SubmitButton>Add &amp; index</SubmitButton>
        </div>
      </div>
    </form>
  );
}

export function RepoList({ initialRepos }: { initialRepos: RepoView[] }) {
  const [repos, setRepos] = useState<RepoView[]>(initialRepos);

  useEffect(() => {
    setRepos(initialRepos);
  }, [initialRepos]);

  const hasActive = repos.some((r) => r.status === "QUEUED" || r.status === "INDEXING");

  useEffect(() => {
    if (!hasActive) return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch("/api/repos", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { repositories?: RepoView[] };
        if (data.repositories) setRepos(data.repositories);
      } catch {
        // Ignore transient network errors while polling.
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [hasActive]);

  if (repos.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-white/15 bg-zinc-950/50 p-8 text-center">
        <p className="text-sm text-zinc-400">
          No repositories connected yet. Add a public GitHub repo above or connect your GitHub App to get started.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {repos.map((repo) => (
        <div
          key={repo.id}
          className="rounded-xl border border-white/10 bg-zinc-950/70 p-4 transition hover:border-white/20"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`https://github.com/${repo.fullName}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-white hover:text-green-400"
                >
                  {repo.fullName}
                </a>
                <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-xs text-zinc-400">
                  {repo.defaultBranch}
                </span>
                {repo.isPrivate && (
                  <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[11px] text-zinc-400">Private</span>
                )}
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${STATUS_STYLE[repo.status]}`}
                >
                  {(repo.status === "QUEUED" || repo.status === "INDEXING") && (
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />
                  )}
                  {STATUS_LABEL[repo.status]}
                </span>
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400">
                {repo.status === "READY" ? (
                  <>
                    <span>{repo.nodeCount.toLocaleString()} nodes</span>
                    <span>{repo.edgeCount.toLocaleString()} edges</span>
                    <span>{repo.communityCount.toLocaleString()} communities</span>
                  </>
                ) : null}
                {repo.lastCommitSha && (
                  <span className="font-mono text-zinc-500">{repo.lastCommitSha.slice(0, 7)}</span>
                )}
                {repo.lastIndexedAt && (
                  <span>Indexed {new Date(repo.lastIndexedAt).toLocaleString()}</span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <form action={reindexRepoAction}>
                <input type="hidden" name="repoId" value={repo.id} />
                <button
                  type="submit"
                  disabled={repo.status === "QUEUED" || repo.status === "INDEXING"}
                  className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/10 disabled:opacity-40"
                >
                  Re-index
                </button>
              </form>
              <form action={deleteRepoAction}>
                <input type="hidden" name="repoId" value={repo.id} />
                <button
                  type="submit"
                  className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/20"
                >
                  Remove
                </button>
              </form>
            </div>
          </div>

          {repo.lastError && (
            <p className="mt-3 rounded-lg bg-red-500/10 px-3 py-2 font-mono text-xs text-red-300 ring-1 ring-red-500/20">
              {repo.lastError}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}
