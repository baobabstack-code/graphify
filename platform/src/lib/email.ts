import "server-only";
import nodemailer from "nodemailer";
import { APP_NAME } from "@/lib/config";

// Email is sent over SMTP (works with Baobab Mail, Brevo, SES, Resend, ...).
// When SMTP is not configured, emails are logged and email verification is
// skipped so the app still works.
export function emailEnabled() {
  return Boolean(process.env.SMTP_HOST && process.env.EMAIL_FROM);
}

let transporter: nodemailer.Transporter | null = null;

function getTransporter() {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT || 587);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
        : undefined,
    });
  }
  return transporter;
}

export async function sendEmail(to: string, subject: string, text: string, html: string) {
  if (!emailEnabled()) {
    console.log(`[email disabled] to=${to} subject=${subject}`);
    return;
  }
  await getTransporter().sendMail({ from: process.env.EMAIL_FROM, to, subject, text, html });
}

function layout(title: string, body: string, cta: { label: string; url: string }) {
  return `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:auto;padding:24px">
  <h2 style="margin:0 0 16px">${title}</h2>
  <p style="color:#444;line-height:1.5">${body}</p>
  <p><a href="${cta.url}" style="display:inline-block;background:#16a34a;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">${cta.label}</a></p>
  <p style="color:#888;font-size:12px">If you didn't request this, you can ignore this email. — ${APP_NAME}</p>
</div>`;
}

export async function sendVerifyEmail(to: string, url: string) {
  await sendEmail(
    to,
    `Confirm your ${APP_NAME} account`,
    `Confirm your email: ${url}`,
    layout("Confirm your email", `Click below to confirm your ${APP_NAME} account. The link expires in 24 hours.`, {
      label: "Confirm email",
      url,
    }),
  );
}

export async function sendResetEmail(to: string, url: string) {
  await sendEmail(
    to,
    `Reset your ${APP_NAME} password`,
    `Reset your password: ${url}`,
    layout("Reset your password", "Click below to choose a new password. The link expires in 1 hour.", {
      label: "Reset password",
      url,
    }),
  );
}
