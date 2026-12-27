import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { OAuthButtons } from "@/components/oauth-buttons";
import { SignupForm } from "../forms";

export const metadata: Metadata = { title: "Sign up" };

export default async function SignupPage() {
  if ((await auth())?.user) redirect("/dashboard");
  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">Create your account</h1>
      <p className="mb-6 text-sm text-zinc-400">Map your code in minutes. Free to start.</p>
      <OAuthButtons />
      <SignupForm />
      <p className="mt-6 text-center text-sm text-zinc-400">
        Already have an account?{" "}
        <Link href="/login" className="text-green-400 hover:underline">
          Log in
        </Link>
      </p>
    </>
  );
}
