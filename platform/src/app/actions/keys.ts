"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { db } from "@/lib/db";

export type CreateKeyState = {
  error?: string;
  createdKey?: string;
  createdName?: string;
};

export async function createApiKeyAction(
  _prev: CreateKeyState,
  formData: FormData,
): Promise<CreateKeyState> {
  const session = await auth();
  if (!session?.user?.id) {
    return { error: "You must be signed in." };
  }

  const name = String(formData.get("name") ?? "").trim();
  if (!name || name.length > 64) {
    return { error: "Provide a key name (1–64 characters)." };
  }

  const rawToken = `bcm_${randomBytes(24).toString("base64url")}`;
  const prefix = `${rawToken.slice(0, 10)}…`;
  const keyHash = createHash("sha256").update(rawToken).digest("hex");

  await db.apiKey.create({
    data: {
      userId: session.user.id,
      name,
      prefix,
      keyHash,
    },
  });

  revalidatePath("/dashboard/keys");
  return { createdKey: rawToken, createdName: name };
}

export async function revokeApiKeyAction(keyId: string) {
  const session = await auth();
  if (!session?.user?.id) return;

  await db.apiKey.updateMany({
    where: { id: keyId, userId: session.user.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });

  revalidatePath("/dashboard/keys");
}
