"use server";

import { headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { AuthError } from "next-auth";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { signIn, signOut } from "@/auth";
import { db } from "@/lib/db";
import { appUrl } from "@/lib/config";
import { emailEnabled, sendResetEmail, sendVerifyEmail } from "@/lib/email";
import { rateLimit } from "@/lib/rate-limit";
import { consumeAuthToken, createAuthToken } from "@/lib/tokens";

export type FormState = { error?: string; message?: string } | undefined;

const email = z.string().trim().toLowerCase().email("Enter a valid email address");
const password = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(200, "Password is too long");

async function clientIp() {
  const h = await headers();
  // Traefik (Coolify's proxy) sets X-Real-Ip to the actual client address;
  // the first X-Forwarded-For entry can be spoofed by the client.
  return h.get("x-real-ip") || h.get("x-forwarded-for")?.split(",").pop()?.trim() || "unknown";
}

function safeRedirect(target: FormDataEntryValue | null) {
  const value = typeof target === "string" ? target : "";
  return value.startsWith("/") && !value.startsWith("//") ? value : "/dashboard";
}

export async function loginAction(_: FormState, form: FormData): Promise<FormState> {
  const ip = await clientIp();
  const parsed = z.object({ email, password: z.string().min(1).max(200) }).safeParse({
    email: form.get("email"),
    password: form.get("password"),
  });
  if (!parsed.success) return { error: "Enter your email and password." };
  if (!rateLimit(`login:${ip}`, 20, 15 * 60_000) || !rateLimit(`login:${parsed.data.email}`, 10, 15 * 60_000)) {
    return { error: "Too many attempts. Try again in a few minutes." };
  }
  try {
    await signIn("credentials", { ...parsed.data, redirectTo: safeRedirect(form.get("callbackUrl")) });
  } catch (err) {
    unstable_rethrow(err);
    if (err instanceof AuthError) {
      if ("code" in err && err.code === "unverified") {
        return { error: "Please confirm your email first. Check your inbox for the link." };
      }
      return { error: "Wrong email or password." };
    }
    throw err;
  }
}

export async function signupAction(_: FormState, form: FormData): Promise<FormState> {
  const ip = await clientIp();
  if (!rateLimit(`signup:${ip}`, 5, 60 * 60_000)) {
    return { error: "Too many sign-ups from your network. Try again later." };
  }
  const parsed = z
    .object({ name: z.string().trim().min(1, "Enter your name").max(100), email, password })
    .safeParse({ name: form.get("name"), email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid details." };
  const { name, email: addr, password: pw } = parsed.data;

  const existing = await db.user.findUnique({ where: { email: addr } });
  if (existing) {
    // Don't reveal which emails are registered.
    if (emailEnabled()) {
      return { message: "Check your email to confirm your account." };
    }
    return { error: "An account with this email already exists. Try logging in." };
  }

  const user = await db.user.create({
    data: { name, email: addr, passwordHash: await bcrypt.hash(pw, 12) },
  });

  if (emailEnabled()) {
    const token = await createAuthToken(user.id, "VERIFY_EMAIL");
    await sendVerifyEmail(addr, appUrl(`/verify-email?token=${token}`));
    return { message: "Almost done! Check your email and click the link to confirm your account." };
  }

  try {
    await signIn("credentials", { email: addr, password: pw, redirectTo: "/dashboard" });
  } catch (err) {
    unstable_rethrow(err);
    throw err;
  }
}

export async function forgotPasswordAction(_: FormState, form: FormData): Promise<FormState> {
  const ip = await clientIp();
  const parsed = email.safeParse(form.get("email"));
  if (!parsed.success) return { error: "Enter a valid email address." };
  if (!rateLimit(`forgot:${ip}`, 5, 60 * 60_000) || !rateLimit(`forgot:${parsed.data}`, 3, 60 * 60_000)) {
    return { error: "Too many requests. Try again later." };
  }
  if (!emailEnabled()) {
    return { error: "Password reset by email isn't available yet. Contact support." };
  }
  const user = await db.user.findUnique({ where: { email: parsed.data } });
  if (user) {
    const token = await createAuthToken(user.id, "RESET_PASSWORD");
    await sendResetEmail(parsed.data, appUrl(`/reset-password?token=${token}`));
  }
  return { message: "If an account exists for that email, we've sent a reset link." };
}

export async function resetPasswordAction(_: FormState, form: FormData): Promise<FormState> {
  const parsed = z
    .object({ token: z.string().min(10).max(200), password, confirm: z.string() })
    .refine((d) => d.password === d.confirm, { message: "Passwords don't match" })
    .safeParse({ token: form.get("token"), password: form.get("password"), confirm: form.get("confirm") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid request." };

  const userId = await consumeAuthToken(parsed.data.token, "RESET_PASSWORD");
  if (!userId) return { error: "This reset link is invalid or has expired. Request a new one." };

  await db.user.update({
    where: { id: userId },
    // Clicking an emailed link also proves the email address.
    data: { passwordHash: await bcrypt.hash(parsed.data.password, 12), emailVerified: new Date() },
  });
  return { message: "Password updated. You can now log in." };
}

export async function oauthAction(form: FormData) {
  const provider = form.get("provider");
  if (provider !== "github" && provider !== "google") return;
  await signIn(provider, { redirectTo: safeRedirect(form.get("callbackUrl")) });
}

export async function logoutAction() {
  await signOut({ redirectTo: "/" });
}
