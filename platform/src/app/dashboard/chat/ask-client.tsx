"use client";

import { useState } from "react";

interface RepoOption {
  id: string;
  fullName: string;
  nodeCount: number;
  communityCount: number;
}

interface SourceNode {
  id: string;
  label: string;
  sourceFile: string;
  community: number | null;
  degree: number;
}

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: SourceNode[];
}

export function AskClient({ repos }: { repos: RepoOption[] }) {
  const [repoId, setRepoId] = useState(repos[0].id);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isAll = repoId === "all";
  const activeRepo = repos.find((r) => r.id === repoId) ?? repos[0];
  const totalNodes = isAll ? repos.reduce((s, r) => s + r.nodeCount, 0) : activeRepo.nodeCount;
  const totalCommunities = isAll ? repos.reduce((s, r) => s + r.communityCount, 0) : activeRepo.communityCount;

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || loading) return;

    setError(null);
    const userMsg: Message = {
      id: `${Date.now()}-u`,
      role: "user",
      content: trimmed,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setQuestion("");
    setLoading(true);

    try {
      const endpoint = isAll ? "/api/repos/all/ask" : `/api/repos/${repoId}/ask`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: trimmed,
          history: messages.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = (await res.json()) as {
        answer?: string;
        error?: string;
        sources?: SourceNode[];
      };
      if (!res.ok) {
        setError(data.error || `Request failed (${res.status})`);
        return;
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-a`,
          role: "assistant",
          content: data.answer || "",
          sources: data.sources,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to ask question");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {repos.length > 1 && (
            <button
              type="button"
              onClick={() => {
                setRepoId("all");
                setMessages([]);
                setError(null);
              }}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                isAll
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                  : "border-white/10 bg-white/[0.02] text-zinc-400 hover:text-white"
              }`}
            >
              All repositories ({repos.length})
            </button>
          )}
          {repos.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => {
                setRepoId(r.id);
                setMessages([]);
                setError(null);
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
        <span className="text-xs text-zinc-500">
          {totalNodes.toLocaleString()} nodes ·{" "}
          {totalCommunities.toLocaleString()} communities
        </span>
      </div>

      <div className="flex h-[62vh] flex-col rounded-xl border border-white/10 bg-white/[0.02]">
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {messages.length === 0 && (
            <div className="space-y-3 text-sm text-zinc-400">
              <p>
                Ask anything about{" "}
                <span className="font-medium text-white">{activeRepo.fullName}</span>{" "}
                — answers are grounded in its knowledge graph and architecture report.
              </p>
              <div className="flex flex-wrap gap-2">
                {[
                  "What are the main modules and entry points?",
                  "Which core symbols have the highest blast radius?",
                  "How is authentication or request routing structured?",
                ].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => setQuestion(prompt)}
                    className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-300 hover:border-emerald-500/40 cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) => (
            <div
              key={m.id}
              className={`rounded-xl p-4 text-sm ${
                m.role === "user"
                  ? "ml-auto max-w-2xl bg-emerald-500/15 text-emerald-100 border border-emerald-500/30"
                  : "mr-auto max-w-3xl bg-black/40 text-zinc-200 border border-white/10"
              }`}
            >
              <div className="whitespace-pre-wrap break-words leading-relaxed">
                {m.content}
              </div>
              {m.sources && m.sources.length > 0 && (
                <div className="mt-3 border-t border-white/10 pt-2">
                  <div className="text-[11px] font-medium text-zinc-400">
                    Graph context ({m.sources.length} nodes):
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {m.sources.slice(0, 6).map((s) => (
                      <span
                        key={s.id}
                        className="rounded bg-white/5 px-2 py-0.5 font-mono text-[11px] text-zinc-300"
                        title={s.sourceFile}
                      >
                        {s.label}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="text-xs text-zinc-400 animate-pulse">
              Querying knowledge graph &amp; generating answer…
            </div>
          )}
          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
              {error}
            </div>
          )}
        </div>

        <form
          onSubmit={handleAsk}
          className="flex items-center gap-2 border-t border-white/10 p-3"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={`Ask about ${activeRepo.fullName}…`}
            disabled={loading}
            className="flex-1 rounded-lg border border-white/10 bg-black/40 px-3.5 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-emerald-500/50 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-black hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
          >
            Ask
          </button>
        </form>
      </div>
    </div>
  );
}
