import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";

/**
 * GitHub App Manifest callback:
 * After the user clicks "Create GitHub App" on GitHub, GitHub redirects here with ?code=...
 * We exchange `code` via POST /app-manifests/{code}/conversions, persist the app ID, slug,
 * private key, and webhook secret in Postgres (used immediately by both graphify-web and
 * graphify-worker), and redirect straight to GitHub's installation page.
 */
export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const code = request.nextUrl.searchParams.get("code");
  if (!code) {
    return NextResponse.redirect(
      new URL("/dashboard/repos?error=Missing+GitHub+manifest+code", request.url),
    );
  }

  try {
    const res = await fetch(
      `https://api.github.com/app-manifests/${encodeURIComponent(code)}/conversions`,
      {
        method: "POST",
        headers: {
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "baobab-code-map",
        },
        cache: "no-store",
      },
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`GitHub conversion failed (${res.status}): ${errText.slice(0, 160)}`);
    }

    const data = (await res.json()) as {
      id?: number;
      slug?: string;
      pem?: string;
      webhook_secret?: string;
    };

    if (!data.id || !data.slug || !data.pem) {
      throw new Error("Incomplete GitHub App manifest response");
    }

    await db.gitHubAppConfig.upsert({
      where: { id: "default" },
      update: {
        appId: String(data.id),
        slug: data.slug,
        privateKey: data.pem,
        webhookSecret: data.webhook_secret ?? "",
      },
      create: {
        id: "default",
        appId: String(data.id),
        slug: data.slug,
        privateKey: data.pem,
        webhookSecret: data.webhook_secret ?? "",
      },
    });

    return NextResponse.redirect(
      `https://github.com/apps/${encodeURIComponent(data.slug)}/installations/new`,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to register GitHub App";
    return NextResponse.redirect(
      new URL(`/dashboard/repos?error=${encodeURIComponent(msg)}`, request.url),
    );
  }
}
