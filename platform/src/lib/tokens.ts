import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import type { AuthTokenPurpose } from "@/generated/prisma/client";

const TTL_MS: Record<AuthTokenPurpose, number> = {
  VERIFY_EMAIL: 24 * 60 * 60 * 1000,
  RESET_PASSWORD: 60 * 60 * 1000,
};

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/** Create a one-time token; only its hash is stored. Older unused tokens of the same purpose are removed. */
export async function createAuthToken(userId: string, purpose: AuthTokenPurpose) {
  const token = randomBytes(32).toString("base64url");
  await db.authToken.deleteMany({ where: { userId, purpose, usedAt: null } });
  await db.authToken.create({
    data: { userId, purpose, tokenHash: hash(token), expires: new Date(Date.now() + TTL_MS[purpose]) },
  });
  return token;
}

/** Atomically consume a token. Returns the user id, or null if invalid/expired/used. */
export async function consumeAuthToken(token: string, purpose: AuthTokenPurpose) {
  const record = await db.authToken.findUnique({ where: { tokenHash: hash(token) } });
  if (!record || record.purpose !== purpose || record.usedAt || record.expires < new Date()) {
    return null;
  }
  const { count } = await db.authToken.updateMany({
    where: { id: record.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  return count === 1 ? record.userId : null;
}
