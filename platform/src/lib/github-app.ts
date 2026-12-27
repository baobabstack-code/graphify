import "server-only";
import { createHmac, createSign, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";

const GITHUB_API = "https://api.github.com";

export interface GitHubAppCredentials {
  appId: string;
  slug: string;
  privateKey: string;
  webhookSecret: string;
}

export async function getGitHubAppCredentials(): Promise<GitHubAppCredentials | null> {
  if (
    process.env.GITHUB_APP_ID &&
    process.env.GITHUB_APP_PRIVATE_KEY &&
    process.env.GITHUB_APP_SLUG
  ) {
    return {
      appId: process.env.GITHUB_APP_ID.trim(),
      slug: process.env.GITHUB_APP_SLUG.trim(),
      privateKey: process.env.GITHUB_APP_PRIVATE_KEY,
      webhookSecret: process.env.GITHUB_APP_WEBHOOK_SECRET ?? "",
    };
  }
  try {
    const row = await db.gitHubAppConfig.findUnique({
      where: { id: "default" },
    });
    if (!row) return null;
    return {
      appId: row.appId,
      slug: row.slug,
      privateKey: row.privateKey,
      webhookSecret: row.webhookSecret,
    };
  } catch {
    return null;
  }
}

export async function githubAppConfigured(): Promise<boolean> {
  return (await getGitHubAppCredentials()) !== null;
}

export async function githubAppInstallUrl(): Promise<string | null> {
  const creds = await getGitHubAppCredentials();
  return creds?.slug ? `https://github.com/apps/${creds.slug}/installations/new` : null;
}

function base64url(input: string | Buffer) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

/** Sign a short-lived RS256 JWT to authenticate as the GitHub App itself. */
export async function createAppJwt(): Promise<string> {
  const creds = await getGitHubAppCredentials();
  if (!creds?.appId || !creds?.privateKey) {
    throw new Error("GitHub App credentials are not configured");
  }
  const privateKey = creds.privateKey.includes("\\n")
    ? creds.privateKey.replace(/\\n/g, "\n")
    : creds.privateKey;
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64url(JSON.stringify({ iat: now - 60, exp: now + 9 * 60, iss: creds.appId }));
  const data = `${header}.${payload}`;
  const signer = createSign("RSA-SHA256");
  signer.update(data);
  signer.end();
  const sig = base64url(signer.sign(privateKey));
  return `${data}.${sig}`;
}

async function ghFetch<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${GITHUB_API}${path}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "baobab-code-map",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`GitHub API ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json() as Promise<T>;
}

export async function getInstallationInfo(installationId: bigint) {
  const jwt = await createAppJwt();
  return ghFetch<{ id: number; account: { login: string; type: string } }>(
    `/app/installations/${installationId}`,
    jwt,
  );
}

export async function getInstallationToken(installationId: bigint): Promise<string> {
  const jwt = await createAppJwt();
  const data = await ghFetch<{ token: string }>(
    `/app/installations/${installationId}/access_tokens`,
    jwt,
    { method: "POST" },
  );
  return data.token;
}

export type InstallationRepo = {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  default_branch: string;
  owner: { login: string };
  description: string | null;
};

export async function listInstallationRepos(installationId: bigint): Promise<InstallationRepo[]> {
  const token = await getInstallationToken(installationId);
  const data = await ghFetch<{ repositories: InstallationRepo[] }>(
    "/installation/repositories?per_page=100",
    token,
  );
  return data.repositories ?? [];
}

export async function verifyGitHubWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
): Promise<boolean> {
  const creds = await getGitHubAppCredentials();
  const secret = creds?.webhookSecret;
  if (!secret || !signatureHeader?.startsWith("sha256=")) return false;
  const expected = `sha256=${createHmac("sha256", secret).update(rawBody).digest("hex")}`;
  const a = Buffer.from(signatureHeader);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const SEGMENT = /^[A-Za-z0-9_.-]+$/;

/** Parse "owner/repo" or "https://github.com/owner/repo(.git)" into { owner, name }. */
export function parseGitHubRepoInput(raw: string): { owner: string; name: string } | null {
  const trimmed = raw.trim().replace(/\/+$/, "");
  const cleaned = trimmed
    .replace(/^https?:\/\/(www\.)?github\.com\//i, "")
    .replace(/^github\.com\//i, "")
    .replace(/\.git$/i, "");
  const parts = cleaned.split("/").filter(Boolean);
  if (parts.length !== 2) return null;
  const [owner, name] = parts;
  if (!SEGMENT.test(owner) || !SEGMENT.test(name)) return null;
  return { owner, name };
}

export async function fetchPublicRepoMeta(owner: string, name: string) {
  const res = await fetch(`${GITHUB_API}/repos/${owner}/${name}`, {
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "baobab-code-map",
    },
    cache: "no-store",
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub returned ${res.status}`);
  return res.json() as Promise<{
    id: number;
    name: string;
    full_name: string;
    private: boolean;
    default_branch: string;
    owner: { login: string };
  }>;
}
