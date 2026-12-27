import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { logoutAction } from "@/app/actions/auth";
import { Logo } from "@/components/logo";
import { APP_NAME } from "@/lib/config";
import { db } from "@/lib/db";
import { isAdminUser } from "@/lib/plans";
import { NavLinks } from "./nav";

export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  const session = await auth();
  if (!session?.user) redirect("/login?callbackUrl=/dashboard");
  const { name, email, image } = session.user;

  const dbUser = await db.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, email: true },
  });
  const admin = isAdminUser(dbUser);

  return (
    <div className="flex flex-1">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-white/10 bg-zinc-950 p-4 md:flex">
        <div className="mb-8 px-2">
          <Logo name={APP_NAME} />
        </div>
        <NavLinks isAdmin={admin} />
        <div className="mt-auto border-t border-white/10 pt-4">
          <div className="flex items-center gap-3 px-2">
            {image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={image} alt="" className="h-8 w-8 rounded-full" />
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-green-600 text-sm font-medium">
                {(name || email || "?").slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{name || "Account"}</p>
              <p className="truncate text-xs text-zinc-500">{email}</p>
            </div>
          </div>
          <form action={logoutAction} className="mt-3">
            <button className="w-full rounded-lg px-3 py-2 text-left text-sm text-zinc-400 hover:bg-white/5 hover:text-white">
              Log out
            </button>
          </form>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-white/10 px-4 py-3 md:hidden">
          <Logo name={APP_NAME} />
          <form action={logoutAction}>
            <button className="text-sm text-zinc-400">Log out</button>
          </form>
        </header>
        <main className="flex-1 p-6 md:p-10">{children}</main>
      </div>
    </div>
  );
}
