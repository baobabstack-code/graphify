import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { KeysManager } from "./keys-manager";

export const dynamic = "force-dynamic";

export default async function KeysPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const keys = await db.apiKey.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      prefix: true,
      createdAt: true,
      lastUsedAt: true,
      revokedAt: true,
    },
  });

  const mcpUrl =
    process.env.NEXT_PUBLIC_GRAPHIFY_MCP_URL ||
    `${(process.env.AUTH_URL || process.env.APP_URL || "https://graphify.baobabstack.duckdns.org").replace(/\/$/, "")}/api/mcp`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white">AI Tool Keys &amp; MCP</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Manage personal API keys scoped strictly to your indexed repositories via your MCP endpoint (
          <code className="text-emerald-400">{mcpUrl}</code>).
        </p>
      </div>

      <KeysManager
        mcpUrl={mcpUrl}
        keys={keys.map((k) => ({
          id: k.id,
          name: k.name,
          prefix: k.prefix,
          createdAt: k.createdAt.toISOString(),
          lastUsedAt: k.lastUsedAt ? k.lastUsedAt.toISOString() : null,
          revokedAt: k.revokedAt ? k.revokedAt.toISOString() : null,
        }))}
      />
    </div>
  );
}
