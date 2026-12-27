"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  forgotPasswordAction,
  loginAction,
  resetPasswordAction,
  signupAction,
} from "@/app/actions/auth";
import { Field, Notice, SubmitButton } from "@/components/form";

export function LoginForm({ callbackUrl, initialError, initialMessage }: { callbackUrl?: string; initialError?: string; initialMessage?: string }) {
  const [state, action] = useActionState(loginAction, undefined);
  return (
    <form action={action} className="space-y-4">
      <Notice error={state?.error ?? initialError} message={state?.error ? undefined : initialMessage} />
      <input type="hidden" name="callbackUrl" value={callbackUrl ?? ""} />
      <Field label="Email" name="email" type="email" autoComplete="email" required />
      <Field label="Password" name="password" type="password" autoComplete="current-password" required />
      <div className="flex justify-end text-sm">
        <Link href="/forgot-password" className="text-zinc-400 hover:text-green-400">
          Forgot password?
        </Link>
      </div>
      <SubmitButton>Log in</SubmitButton>
    </form>
  );
}

export function SignupForm() {
  const [state, action] = useActionState(signupAction, undefined);
  if (state?.message) return <Notice message={state.message} />;
  return (
    <form action={action} className="space-y-4">
      <Notice error={state?.error} />
      <Field label="Name" name="name" autoComplete="name" required />
      <Field label="Email" name="email" type="email" autoComplete="email" required />
      <Field label="Password" name="password" type="password" autoComplete="new-password" minLength={8} required placeholder="At least 8 characters" />
      <SubmitButton>Create account</SubmitButton>
    </form>
  );
}

export function ForgotForm() {
  const [state, action] = useActionState(forgotPasswordAction, undefined);
  return (
    <form action={action} className="space-y-4">
      <Notice {...(state ?? {})} />
      <Field label="Email" name="email" type="email" autoComplete="email" required />
      <SubmitButton>Send reset link</SubmitButton>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const [state, action] = useActionState(resetPasswordAction, undefined);
  if (state?.message) {
    return (
      <div className="space-y-4">
        <Notice message={state.message} />
        <Link href="/login" className="block text-center text-sm text-green-400 hover:underline">
          Go to login
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <Notice error={state?.error} />
      <input type="hidden" name="token" value={token} />
      <Field label="New password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      <Field label="Confirm new password" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
      <SubmitButton>Update password</SubmitButton>
    </form>
  );
}
