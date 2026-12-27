import "server-only";
import { db } from "@/lib/db";
import type { UserPlan, UserRole } from "@/generated/prisma/client";

export const PLAN_LIMITS: Record<UserPlan, { maxRepos: number; maxKeys: number; label: string }> = {
  FREE: { maxRepos: 5, maxKeys: 5, label: "Free" },
  PRO: { maxRepos: 100, maxKeys: 50, label: "Pro" },
};

function envAdminEmails(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isAdminUser(user: { role?: UserRole | string; email?: string | null } | null | undefined): boolean {
  if (!user) return false;
  if (user.role === "ADMIN") return true;
  if (user.email && envAdminEmails().has(user.email.toLowerCase())) return true;
  return false;
}

export async function getUserEntitlements(userId: string) {
  const [user, repoCount, activeKeyCount] = await Promise.all([
    db.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, role: true, plan: true },
    }),
    db.repository.count({ where: { userId } }),
    db.apiKey.count({ where: { userId, revokedAt: null } }),
  ]);

  const plan: UserPlan = user?.plan ?? "FREE";
  const admin = isAdminUser(user);
  const limits = PLAN_LIMITS[plan];

  return {
    plan,
    planLabel: admin ? "Admin" : limits.label,
    isAdmin: admin,
    repoCount,
    maxRepos: admin ? 1000 : limits.maxRepos,
    activeKeyCount,
    maxKeys: admin ? 100 : limits.maxKeys,
  };
}
