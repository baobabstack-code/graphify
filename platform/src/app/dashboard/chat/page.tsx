import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { AskClient } from "./ask-client";

export const dynamic = "force-dynamic";

export default async function AskPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const repos = await db.repository.findMany({
    where: { userId: session.user.id, status: "READY" },
    orderBy: { lastIndexedAt: "desc" },
    select: { id: true, fullName: true, nodeCount: true, communityCount: true },
  });

  if (repos.length === 0) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-white">Ask Your Codebase</h1>
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-6 text-sm text-zinc-400">
          No indexed repositories yet.{" "}
          <Link href="/dashboard/repos" className="text-emerald-400 hover:underline">
            Add &amp; index a repository
          </Link>{" "}
          first to ask questions grounded in its knowledge graph.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white">Ask Your Codebase</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Chat directly with your repository&apos;s Graphify knowledge graph powered by LiteLLM.
        </p>
      </div>
      <AskClient repos={repos} />
    </div>
  );
}
