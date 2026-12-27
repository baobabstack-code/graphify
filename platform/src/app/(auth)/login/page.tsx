import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { OAuthButtons } from "@/components/oauth-buttons";
import { LoginForm } from "../forms";

export const metadata: Metadata = { title: "Log in" };

const ERRORS: Record<string, string> = {
  InvalidLink: "That link is invalid or has expired.",
  OAuthAccountNotLinked: "This email is already used with a different sign-in method.",
  AccessDenied: "Access denied.",
  Configuration: "Sign-in is temporarily unavailable. Please try again.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const callbackUrl = typeof params.callbackUrl === "string" ? params.callbackUrl : undefined;
  if ((await auth())?.user) redirect("/dashboard");
  const errorKey = typeof params.error === "string" ? params.error : undefined;

  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">Welcome back</h1>
      <p className="mb-6 text-sm text-zinc-400">Log in to your account</p>
      <OAuthButtons callbackUrl={callbackUrl} />
      <LoginForm
        callbackUrl={callbackUrl}
        initialError={errorKey ? (ERRORS[errorKey] ?? "Sign-in failed. Please try again.") : undefined}
        initialMessage={params.verified ? "Email confirmed! You can log in now." : undefined}
      />
      <p className="mt-6 text-center text-sm text-zinc-400">
        New here?{" "}
        <Link href="/signup" className="text-green-400 hover:underline">
          Create an account
        </Link>
      </p>
    </>
  );
}
