import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { appUrl } from "@/lib/config";
import { getInstallationInfo, githubAppConfigured } from "@/lib/github-app";

// GitHub redirects here after a user installs or updates the GitHub App.
export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    const callback = `${request.nextUrl.pathname}${request.nextUrl.search}`;
    const login = new URL(appUrl("/login"));
    login.searchParams.set("callbackUrl", callback);
    return NextResponse.redirect(login);
  }

  const rawId = request.nextUrl.searchParams.get("installation_id");
  const target = new URL(appUrl("/dashboard/repos"));

  if (!(await githubAppConfigured()) || !rawId || !/^\d+$/.test(rawId)) {
    target.searchParams.set("error", "invalid_installation");
    return NextResponse.redirect(target);
  }

  try {
    const installationId = BigInt(rawId);
    const info = await getInstallationInfo(installationId);
    await db.gitHubInstallation.upsert({
      where: { installationId },
      update: {
        userId: session.user.id,
        accountLogin: info.account.login,
        accountType: info.account.type,
      },
      create: {
        installationId,
        userId: session.user.id,
        accountLogin: info.account.login,
        accountType: info.account.type,
      },
    });
    target.searchParams.set("connected", info.account.login);
  } catch (err) {
    console.error("[github/setup] failed:", err);
    target.searchParams.set("error", "installation_failed");
  }

  return NextResponse.redirect(target);
}
