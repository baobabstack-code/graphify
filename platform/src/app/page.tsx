import Link from "next/link";
import { auth } from "@/auth";
import { Logo } from "@/components/logo";
import { APP_NAME } from "@/lib/config";

const FEATURES = [
  { title: "Connect GitHub", body: "Pick your public or private repos. We re-index on every push." },
  { title: "Code map", body: "Every function, class and call, linked and explained, built from real code." },
  { title: "Wiki", body: "Readable pages for each part of your codebase, generated for you." },
  { title: "Interactive graph", body: "Explore how everything connects, visually." },
  { title: "Ask questions", body: "Chat with your codebase and get answers that cite real files." },
  { title: "Works with your AI tools", body: "Plug Cursor, Claude Code, Gemini CLI or Antigravity in with one key." },
];

export default async function Home() {
  const session = await auth();
  return (
    <div className="bg-grid relative flex flex-1 flex-col">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(34,197,94,0.18),transparent_55%)]" />
      <header className="relative mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
        <Logo name={APP_NAME} />
        <nav className="flex items-center gap-3 text-sm">
          {session?.user ? (
            <Link href="/dashboard" className="rounded-lg bg-green-600 px-4 py-2 font-medium hover:bg-green-500">
              Open dashboard
            </Link>
          ) : (
            <>
              <Link href="/login" className="px-3 py-2 text-zinc-300 hover:text-white">
                Log in
              </Link>
              <Link href="/signup" className="rounded-lg bg-green-600 px-4 py-2 font-medium hover:bg-green-500">
                Start free
              </Link>
            </>
          )}
        </nav>
      </header>

      <main className="relative mx-auto w-full max-w-6xl flex-1 px-6">
        <section className="py-20 text-center sm:py-28">
          <h1 className="mx-auto max-w-3xl text-4xl font-semibold tracking-tight sm:text-6xl">
            Understand any codebase <span className="text-green-400">in minutes</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-zinc-400">
            {APP_NAME} turns your GitHub repos into a living code map, wiki and knowledge graph that you and your AI
            tools can ask anything.
          </p>
          <div className="mt-10 flex justify-center gap-3">
            <Link href={session?.user ? "/dashboard" : "/signup"} className="rounded-lg bg-green-600 px-6 py-3 font-medium hover:bg-green-500">
              {session?.user ? "Go to dashboard" : "Get started, it's free"}
            </Link>
          </div>
        </section>

        <section className="grid gap-4 pb-24 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-xl border border-white/10 bg-zinc-950/60 p-5">
              <h3 className="font-medium">{f.title}</h3>
              <p className="mt-2 text-sm text-zinc-400">{f.body}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="relative border-t border-white/5 py-6 text-center text-xs text-zinc-500">
        © {new Date().getFullYear()} {APP_NAME}. Built on the open-source Graphify engine (Apache-2.0).
      </footer>
    </div>
  );
}
