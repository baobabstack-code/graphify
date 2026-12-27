import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";

export interface AuthenticatedApiKey {
  keyId: string;
  userId: string;
  keyName: string;
}

/**
 * Authenticates an MCP request via `Authorization: Bearer <token>` or `x-api-key: <token>`.
 * Updates `lastUsedAt` asynchronously on valid keys.
 */
export async function authenticateApiKey(req: Request): Promise<AuthenticatedApiKey | null> {
  const authHeader = req.headers.get("authorization") ?? "";
  let rawToken = "";
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    rawToken = authHeader.slice(7).trim();
  } else {
    rawToken = (req.headers.get("x-api-key") ?? "").trim();
  }

  if (!rawToken || rawToken.length < 12) return null;

  const keyHash = createHash("sha256").update(rawToken).digest("hex");
  const record = await db.apiKey.findFirst({
    where: { keyHash, revokedAt: null },
    select: { id: true, userId: true, name: true },
  });
  if (!record) return null;

  // Best-effort update of lastUsedAt without delaying the MCP response.
  void db.apiKey
    .update({ where: { id: record.id }, data: { lastUsedAt: new Date() } })
    .catch(() => {});

  return { keyId: record.id, userId: record.userId, keyName: record.name };
}
