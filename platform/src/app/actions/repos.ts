"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { fetchPublicRepoMeta, parseGitHubRepoInput } from "@/lib/github-app";
import { getUserEntitlements } from "@/lib/plans";

export type RepoActionState = { error?: string; message?: string } | undefined;

async function requireUserId() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");
  return session.user.id;
}

export async function addPublicRepoAction(_: RepoActionState, form: FormData): Promise<RepoActionState> {
  const userId = await requireUserId();
  const raw = String(form.get("repo") ?? "");
  const branchOverride = String(form.get("branch") ?? "").trim();

  const parsed = parseGitHubRepoInput(raw);
  if (!parsed) {
    return { error: "Enter a GitHub repo like owner/name or https://github.com/owner/name" };
  }

  let meta;
  try {
    meta = await fetchPublicRepoMeta(parsed.owner, parsed.name);
  } catch (err) {
    console.error("[addPublicRepo] GitHub fetch failed:", err);
    return { error: "Could not reach GitHub right now. Try again in a moment." };
  }

  if (!meta) {
    return {
      error: "Repository not found or is private. For private repos, connect the GitHub App below.",
    };
  }

  const fullName = meta.full_name;
  const branch = branchOverride || meta.default_branch || "main";

  const existing = await db.repository.findUnique({
    where: { userId_fullName: { userId, fullName } },
    select: { id: true },
  });
  if (!existing) {
    const quota = await getUserEntitlements(userId);
    if (quota.repoCount >= quota.maxRepos) {
      return {
        error: `You reached your ${quota.planLabel} plan limit of ${quota.maxRepos} repositories. Remove a repo or upgrade to Pro.`,
      };
    }
  }

  const repo = await db.repository.upsert({
    where: { userId_fullName: { userId, fullName } },
    update: {
      defaultBranch: branch,
      status: "QUEUED",
      lastError: null,
    },
    create: {
      userId,
      githubRepoId: BigInt(meta.id),
      owner: meta.owner.login,
      name: meta.name,
      fullName,
      defaultBranch: branch,
      isPrivate: meta.private,
      status: "QUEUED",
    },
  });

  await db.indexJob.create({
    data: {
      repositoryId: repo.id,
      status: "QUEUED",
      trigger: "initial",
    },
  });

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/repos");
  return { message: `Queued ${fullName} (${branch}) for indexing.` };
}

export async function connectInstallationRepoAction(form: FormData) {
  const userId = await requireUserId();
  const installationIdRaw = String(form.get("installationId") ?? "");
  const owner = String(form.get("owner") ?? "").trim();
  const name = String(form.get("name") ?? "").trim();
  const defaultBranch = String(form.get("defaultBranch") ?? "main").trim() || "main";
  const isPrivate = form.get("isPrivate") === "true";
  const githubRepoIdRaw = String(form.get("githubRepoId") ?? "");

  if (!/^\d+$/.test(installationIdRaw) || !owner || !name) return;

  const installationId = BigInt(installationIdRaw);
  const owned = await db.gitHubInstallation.findFirst({
    where: { installationId, userId },
    select: { id: true },
  });
  if (!owned) return;

  const fullName = `${owner}/${name}`;
  const repo = await db.repository.upsert({
    where: { userId_fullName: { userId, fullName } },
    update: {
      installationId,
      defaultBranch,
      isPrivate,
      status: "QUEUED",
      lastError: null,
    },
    create: {
      userId,
      installationId,
      githubRepoId: /^\d+$/.test(githubRepoIdRaw) ? BigInt(githubRepoIdRaw) : null,
      owner,
      name,
      fullName,
      defaultBranch,
      isPrivate,
      status: "QUEUED",
    },
  });

  await db.indexJob.create({
    data: {
      repositoryId: repo.id,
      status: "QUEUED",
      trigger: "initial",
    },
  });

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/repos");
}

export async function reindexRepoAction(form: FormData) {
  const userId = await requireUserId();
  const repoId = String(form.get("repoId") ?? "");
  if (!repoId) return;

  const repo = await db.repository.findFirst({ where: { id: repoId, userId }, select: { id: true } });
  if (!repo) return;

  await db.$transaction([
    db.repository.update({
      where: { id: repo.id },
      data: { status: "QUEUED", lastError: null },
    }),
    db.indexJob.create({
      data: {
        repositoryId: repo.id,
        status: "QUEUED",
        trigger: "manual",
      },
    }),
  ]);

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/repos");
}

export async function deleteRepoAction(form: FormData) {
  const userId = await requireUserId();
  const repoId = String(form.get("repoId") ?? "");
  if (!repoId) return;

  await db.repository.deleteMany({ where: { id: repoId, userId } });
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/repos");
}
