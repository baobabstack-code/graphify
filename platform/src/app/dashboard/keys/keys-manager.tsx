"use client";

import { useActionState, useState, useTransition } from "react";
import {
  createApiKeyAction,
  revokeApiKeyAction,
  type CreateKeyState,
} from "@/app/actions/keys";

interface ApiKeyItem {
  id: string;
  name: string;
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

export function KeysManager({
  keys,
  mcpUrl,
}: {
  keys: ApiKeyItem[];
  mcpUrl: string;
}) {
  const [state, formAction, pending] = useActionState<CreateKeyState, FormData>(
    createApiKeyAction,
    {},
  );
  const [isRevoking, startRevoke] = useTransition();
  const [copied, setCopied] = useState<string | null>(null);

  const copyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // Ignore clipboard error
    }
  };

  const activeKeys = keys.filter((k) => !k.revokedAt);
  const sampleToken = state.createdKey || "YOUR_API_KEY";

  const openhandsSnippet = JSON.stringify(
    {
      graphify: {
        url: mcpUrl,
        transport: "http",
        auth: { strategy: "api_key", value: sampleToken },
        enabled: true,
      },
    },
    null,
    2,
  );

  const claudeSnippet = JSON.stringify(
    {
      mcpServers: {
        graphify: {
          type: "http",
          url: mcpUrl,
          headers: { Authorization: `Bearer ${sampleToken}` },
        },
      },
    },
    null,
    2,
  );

  return (
    <div className="space-y-6">
      {/* Create key form */}
      <div className="rounded-xl border border-white/10 bg-white/[0.02] p-5">
        <h2 className="text-sm font-semibold text-white">Create an AI tool key</h2>
        <p className="mt-1 text-xs text-zinc-400">
          Generate a personal key to connect OpenHands, Claude Code, Cursor, or Hermes Agent.
        </p>

        {state.error && (
          <div className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {state.error}
          </div>
        )}

        {state.createdKey && (
          <div className="mt-3 space-y-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs">
            <div className="font-medium text-emerald-300">
              Key &ldquo;{state.createdName}&rdquo; created — copy it now (it won&apos;t be shown again):
            </div>
            <div className="flex items-center gap-2">
              <code className="flex-1 overflow-x-auto rounded bg-black/50 px-2.5 py-1.5 font-mono text-emerald-200">
                {state.createdKey}
              </code>
              <button
                type="button"
                onClick={() => copyText("new-key", state.createdKey!)}
                className="rounded-lg bg-emerald-500 px-3 py-1.5 font-medium text-black hover:bg-emerald-400 cursor-pointer"
              >
                {copied === "new-key" ? "Copied!" : "Copy"}
              </button>
            </div>
          </div>
        )}

        <form action={formAction} className="mt-4 flex flex-wrap gap-2">
          <input
            type="text"
            name="name"
            required
            placeholder="e.g. OpenHands Coolify, Claude Code, Cursor"
            className="min-w-[240px] flex-1 rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-emerald-500/50 focus:outline-none"
          />
          <button
            type="submit"
            disabled={pending}
            className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-black hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
          >
            {pending ? "Creating…" : "Create key"}
          </button>
        </form>
      </div>

      {/* Existing keys */}
      <div className="rounded-xl border border-white/10 bg-white/[0.02] p-5">
        <h2 className="text-sm font-semibold text-white">
          Active keys ({activeKeys.length})
        </h2>
        {activeKeys.length === 0 ? (
          <p className="mt-2 text-xs text-zinc-500">No active keys yet.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {activeKeys.map((k) => (
              <div
                key={k.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/30 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <div className="font-medium text-white">{k.name}</div>
                  <div className="mt-0.5 font-mono text-[11px] text-zinc-400">
                    {k.prefix} · Created {new Date(k.createdAt).toLocaleDateString()}
                    {k.lastUsedAt ? ` · Last used ${new Date(k.lastUsedAt).toLocaleString()}` : " · Never used"}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isRevoking}
                  onClick={() => startRevoke(() => revokeApiKeyAction(k.id))}
                  className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1 text-red-300 hover:bg-red-500/20 cursor-pointer"
                >
                  Revoke
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* MCP Connection Snippets */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
              OpenHands MCP Config
            </h3>
            <button
              type="button"
              onClick={() => copyText("openhands", openhandsSnippet)}
              className="text-xs text-emerald-400 hover:underline cursor-pointer"
            >
              {copied === "openhands" ? "Copied!" : "Copy"}
            </button>
          </div>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-black/50 p-3 font-mono text-[11px] text-zinc-300">
            {openhandsSnippet}
          </pre>
        </div>

        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
              Claude Code / Cursor / Hermes MCP
            </h3>
            <button
              type="button"
              onClick={() => copyText("claude", claudeSnippet)}
              className="text-xs text-emerald-400 hover:underline cursor-pointer"
            >
              {copied === "claude" ? "Copied!" : "Copy"}
            </button>
          </div>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-black/50 p-3 font-mono text-[11px] text-zinc-300">
            {claudeSnippet}
          </pre>
        </div>
      </div>
    </div>
  );
}
