import type { Metadata } from "next";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import {
  githubAppConfigured,
  githubAppInstallUrl,
  listInstallationRepos,
  type InstallationRepo,
} from "@/lib/github-app";
import { connectInstallationRepoAction } from "@/app/actions/repos";
import { Notice } from "@/components/form";
import { AddPublicRepoForm, RepoList, type RepoView } from "./repo-manager";

export const metadata: Metadata = { title: "Repositories" };

export default async function RepositoriesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await auth();
  const userId = session!.user.id;
  const params = await searchParams;

  const [repos, installations] = await Promise.all([
    db.repository.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
    }),
    db.gitHubInstallation.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const connectedNames = new Set(repos.map((r) => r.fullName.toLowerCase()));
  const installUrl = await githubAppInstallUrl();
  const appReady = await githubAppConfigured();

  let availableFromApp: Array<{ installationId: string; accountLogin: string; repos: InstallationRepo[] }> = [];
  if (appReady && installations.length > 0) {
    const fetched = await Promise.all(
      installations.map(async (inst) => {
        try {
          const list = await listInstallationRepos(inst.installationId);
          return {
            installationId: inst.installationId.toString(),
            accountLogin: inst.accountLogin,
            repos: list.filter((r) => !connectedNames.has(r.full_name.toLowerCase())),
          };
        } catch (err) {
          console.error("[repos/page] listInstallationRepos failed:", err);
          return {
            installationId: inst.installationId.toString(),
            accountLogin: inst.accountLogin,
            repos: [],
          };
        }
      }),
    );
    availableFromApp = fetched;
  }

  const initialRepos: RepoView[] = repos.map((r) => ({
    id: r.id,
    owner: r.owner,
    name: r.name,
    fullName: r.fullName,
    defaultBranch: r.defaultBranch,
    isPrivate: r.isPrivate,
    status: r.status,
    lastCommitSha: r.lastCommitSha,
    lastIndexedAt: r.lastIndexedAt ? r.lastIndexedAt.toISOString() : null,
    lastError: r.lastError,
    nodeCount: r.nodeCount,
    edgeCount: r.edgeCount,
    communityCount: r.communityCount,
  }));

  const connectedBanner =
    typeof params.connected === "string"
      ? `Connected GitHub account ${params.connected}. Pick repositories below to index.`
      : undefined;
  const errorBanner =
    typeof params.error === "string"
      ? "Could not complete GitHub App connection. Try again."
      : undefined;

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Repositories</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Connect GitHub repositories to build a code map, wiki, and knowledge graph.
          </p>
        </div>
        {appReady && installUrl && (
          <a
            href={installUrl}
            className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-green-500"
          >
            {installations.length > 0 ? "Manage GitHub App" : "Connect GitHub App"}
          </a>
        )}
      </div>

      <Notice error={errorBanner} message={connectedBanner} />

      <section className="rounded-2xl border border-white/10 bg-zinc-950/60 p-5">
        <h2 className="text-sm font-medium text-zinc-200">Add any public GitHub repository</h2>
        <p className="mb-3 mt-1 text-xs text-zinc-400">
          Paste a repository name or URL to queue an immediate Graphify index.
        </p>
        <AddPublicRepoForm />
      </section>

      {appReady && availableFromApp.some((g) => g.repos.length > 0) && (
        <section className="rounded-2xl border border-white/10 bg-zinc-950/60 p-5">
          <h2 className="text-sm font-medium text-zinc-200">Available from your GitHub App</h2>
          <p className="mb-4 mt-1 text-xs text-zinc-400">
            Includes private repos and automatic re-indexing on every push.
          </p>
          <div className="space-y-4">
            {availableFromApp.map((group) =>
              group.repos.length === 0 ? null : (
                <div key={group.installationId} className="space-y-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                    {group.accountLogin}
                  </p>
                  <div className="divide-y divide-white/5 rounded-xl border border-white/10">
                    {group.repos.slice(0, 30).map((r) => (
                      <div key={r.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-zinc-200">
                            {r.full_name}{" "}
                            {r.private && (
                              <span className="ml-1 rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400">
                                Private
                              </span>
                            )}
                          </p>
                          {r.description && (
                            <p className="truncate text-xs text-zinc-500">{r.description}</p>
                          )}
                        </div>
                        <form action={connectInstallationRepoAction}>
                          <input type="hidden" name="installationId" value={group.installationId} />
                          <input type="hidden" name="githubRepoId" value={String(r.id)} />
                          <input type="hidden" name="owner" value={r.owner.login} />
                          <input type="hidden" name="name" value={r.name} />
                          <input type="hidden" name="defaultBranch" value={r.default_branch} />
                          <input type="hidden" name="isPrivate" value={String(r.private)} />
                          <button
                            type="submit"
                            className="shrink-0 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-green-600"
                          >
                            Connect
                          </button>
                        </form>
                      </div>
                    ))}
                  </div>
                </div>
              ),
            )}
          </div>
        </section>
      )}

      {!appReady && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-5">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-white">
              Enable private repos &amp; auto re-index on push (1-click setup)
            </h2>
            <p className="text-xs text-zinc-400">
              Creates a pre-configured GitHub App for Baobab Code Map with read-only repo access
              and push webhooks — credentials are saved automatically with zero manual copy-pasting.
            </p>
          </div>
          <form
            action="https://github.com/settings/apps/new"
            method="post"
            className="shrink-0"
          >
            <input
              type="hidden"
              name="manifest"
              value={JSON.stringify({
                name: `Baobab Code Map ${Math.floor(1000 + Math.random() * 9000)}`,
                url: process.env.AUTH_URL || "https://graphify.baobabstack.duckdns.org",
                hook_attributes: {
                  url: `${(process.env.AUTH_URL || "https://graphify.baobabstack.duckdns.org").replace(/\/+$/, "")}/api/webhooks/github`,
                  active: true,
                },
                redirect_url: `${(process.env.AUTH_URL || "https://graphify.baobabstack.duckdns.org").replace(/\/+$/, "")}/api/github/manifest/callback`,
                setup_url: `${(process.env.AUTH_URL || "https://graphify.baobabstack.duckdns.org").replace(/\/+$/, "")}/api/github/setup`,
                setup_on_update: true,
                public: false,
                default_permissions: {
                  contents: "read",
                  metadata: "read",
                },
                default_events: ["push"],
              })}
            />
            <button
              type="submit"
              className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-black hover:bg-emerald-400 cursor-pointer"
            >
              Create GitHub App (1-Click)
            </button>
          </form>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-sm font-medium text-zinc-200">
          Your repositories ({initialRepos.length})
        </h2>
        <RepoList initialRepos={initialRepos} />
      </section>
    </div>
  );
}
