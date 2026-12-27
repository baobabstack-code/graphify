"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { isAdminUser } from "@/lib/plans";

async function requireAdmin() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, email: true, role: true },
  });
  if (!isAdminUser(user)) throw new Error("Forbidden");
  return user!;
}

export async function setUserPlanAction(formData: FormData) {
  await requireAdmin();
  const userId = String(formData.get("userId") ?? "");
  const plan = formData.get("plan") === "PRO" ? "PRO" : "FREE";
  if (!userId) return;
  await db.user.update({ where: { id: userId }, data: { plan } });
  revalidatePath("/dashboard/admin");
  revalidatePath("/dashboard");
}

export async function setUserRoleAction(formData: FormData) {
  const admin = await requireAdmin();
  const userId = String(formData.get("userId") ?? "");
  const role = formData.get("role") === "ADMIN" ? "ADMIN" : "USER";
  if (!userId || userId === admin.id) return;
  await db.user.update({ where: { id: userId }, data: { role } });
  revalidatePath("/dashboard/admin");
}

export async function retryIndexJobAction(formData: FormData) {
  await requireAdmin();
  const repoId = String(formData.get("repositoryId") ?? "");
  if (!repoId) return;
  await db.$transaction([
    db.repository.update({
      where: { id: repoId },
      data: { status: "QUEUED", lastError: null },
    }),
    db.indexJob.create({
      data: { repositoryId: repoId, status: "QUEUED", trigger: "admin-retry" },
    }),
  ]);
  revalidatePath("/dashboard/admin");
}
