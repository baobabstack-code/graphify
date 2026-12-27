import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { consumeAuthToken } from "@/lib/tokens";
import { appUrl } from "@/lib/config";

// Confirms an email address from the link sent at sign-up.
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  const userId = token ? await consumeAuthToken(token, "VERIFY_EMAIL") : null;
  const target = new URL(appUrl("/login"));
  if (userId) {
    await db.user.update({ where: { id: userId }, data: { emailVerified: new Date() } });
    target.searchParams.set("verified", "1");
  } else {
    target.searchParams.set("error", "InvalidLink");
  }
  return NextResponse.redirect(target);
}
