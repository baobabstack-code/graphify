import type { Metadata } from "next";
import Link from "next/link";
import { Notice } from "@/components/form";
import { ResetForm } from "../forms";

export const metadata: Metadata = { title: "Reset password" };

export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  const { token } = await searchParams;
  return (
    <>
      <h1 className="mb-6 text-xl font-semibold">Choose a new password</h1>
      {typeof token === "string" && token ? (
        <ResetForm token={token} />
      ) : (
        <div className="space-y-4">
          <Notice error="This reset link is missing or broken." />
          <Link href="/forgot-password" className="block text-center text-sm text-green-400 hover:underline">
            Request a new link
          </Link>
        </div>
      )}
    </>
  );
}
