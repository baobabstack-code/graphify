import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { isAdminUser } from "@/lib/plans";
import {
  retryIndexJobAction,
  setUserPlanAction,
  setUserRoleAction,
} from "@/app/actions/admin";

export const metadata: Metadata = { title: "Admin" };
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const currentUser = await db.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, email: true, role: true },
  });
  if (!isAdminUser(currentUser)) {
    redirect("/dashboard");
  }

  const [
    userCount,
    repoCount,
    activeKeyCount,
    jobCounts,
    users,
    recentJobs,
  ] = await Promise.all([
    db.user.count(),
    db.repository.count(),
    db.apiKey.count({ where: { revokedAt: null } }),
    db.indexJob.groupBy({ by: ["status"], _count: true }),
    db.user.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        plan: true,
        createdAt: true,
        _count: { select: { repositories: true, apiKeys: true } },
      },
    }),
    db.indexJob.findMany({
      orderBy: { createdAt: "desc" },
      take: 25,
      include: {
        repository: { select: { id: true, fullName: true } },
      },
    }),
  ]);

  const countByStatus = Object.fromEntries(jobCounts.map((j) => [j.status, j._count]));

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-white">Admin Console</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Platform overview, user plans, and indexing job queue health.
        </p>
      </div>

      {/* Platform stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Users" value={userCount} />
        <StatCard label="Repositories" value={repoCount} />
        <StatCard label="Active MCP Keys" value={activeKeyCount} />
        <StatCard label="Jobs Queued / Running" value={(countByStatus.QUEUED ?? 0) + (countByStatus.RUNNING ?? 0)} />
        <StatCard label="Jobs Failed" value={countByStatus.FAILED ?? 0} tone="red" />
      </div>

      {/* Users table */}
      <section className="rounded-xl border border-white/10 bg-zinc-950/60">
        <div className="border-b border-white/10 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-white">Users ({users.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-zinc-400">
              <tr>
                <th className="px-4 py-2.5">User</th>
                <th className="px-4 py-2.5">Plan</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5">Repos</th>
                <th className="px-4 py-2.5">Keys</th>
                <th className="px-4 py-2.5">Joined</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3">
                    <div className="font-medium text-white">{u.name || "—"}</div>
                    <div className="text-zinc-500">{u.email}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        u.plan === "PRO"
                          ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
                          : "bg-white/5 text-zinc-300"
                      }`}
                    >
                      {u.plan}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-zinc-300">{u.role}</td>
                  <td className="px-4 py-3 text-zinc-300">{u._count.repositories}</td>
                  <td className="px-4 py-3 text-zinc-300">{u._count.apiKeys}</td>
                  <td className="px-4 py-3 text-zinc-500">{u.createdAt.toLocaleDateString()}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <form action={setUserPlanAction}>
                        <input type="hidden" name="userId" value={u.id} />
                        <input type="hidden" name="plan" value={u.plan === "PRO" ? "FREE" : "PRO"} />
                        <button className="rounded border border-white/10 bg-white/5 px-2.5 py-1 text-zinc-200 hover:bg-white/10 cursor-pointer">
                          {u.plan === "PRO" ? "Set Free" : "Upgrade Pro"}
                        </button>
                      </form>
                      {u.id !== currentUser!.id && (
                        <form action={setUserRoleAction}>
                          <input type="hidden" name="userId" value={u.id} />
                          <input type="hidden" name="role" value={u.role === "ADMIN" ? "USER" : "ADMIN"} />
                          <button className="rounded border border-white/10 bg-white/5 px-2.5 py-1 text-zinc-400 hover:text-white cursor-pointer">
                            {u.role === "ADMIN" ? "Demote" : "Make Admin"}
                          </button>
                        </form>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Recent index jobs */}
      <section className="rounded-xl border border-white/10 bg-zinc-950/60">
        <div className="border-b border-white/10 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-white">Recent Index Jobs</h2>
        </div>
        <div className="divide-y divide-white/5">
          {recentJobs.length === 0 ? (
            <p className="p-5 text-xs text-zinc-500">No index jobs yet.</p>
          ) : (
            recentJobs.map((job) => (
              <div key={job.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-white">{job.repository.fullName}</span>
                    <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[11px] text-zinc-400">
                      {job.status}
                    </span>
                    <span className="text-zinc-500">trigger: {job.trigger}</span>
                    {job.commitSha && (
                      <span className="font-mono text-zinc-500">{job.commitSha.slice(0, 7)}</span>
                    )}
                  </div>
                  {job.error && (
                    <p className="truncate font-mono text-[11px] text-red-300">{job.error}</p>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-zinc-500">{job.createdAt.toLocaleString()}</span>
                  {job.status === "FAILED" && (
                    <form action={retryIndexJobAction}>
                      <input type="hidden" name="repositoryId" value={job.repository.id} />
                      <button className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-emerald-300 hover:bg-emerald-500/20 cursor-pointer">
                        Retry
                      </button>
                    </form>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

function StatCard({ label, value, tone }: { label: string; value: number; tone?: "red" }) {
  return (
    <div className="rounded-xl border border-white/10 bg-zinc-950/60 p-4">
      <p className="text-xs text-zinc-400">{label}</p>
      <p className={`mt-1 text-2xl font-semibold ${tone === "red" && value > 0 ? "text-red-400" : "text-white"}`}>
        {value.toLocaleString()}
      </p>
    </div>
  );
}
