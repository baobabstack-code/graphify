import NextAuth, { CredentialsSignin, type NextAuthConfig } from "next-auth";
import { PrismaAdapter } from "@auth/prisma-adapter";
import Credentials from "next-auth/providers/credentials";
import GitHub from "next-auth/providers/github";
import Google from "next-auth/providers/google";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { emailEnabled } from "@/lib/email";
import { enabledProviders } from "@/lib/config";

class EmailNotVerified extends CredentialsSignin {
  code = "unverified";
}

const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(200),
});

const DUMMY_HASH = bcrypt.hashSync("timing-equalizer", 12);

const providers: NextAuthConfig["providers"] = [];

// OAuth emails from GitHub/Google are verified by the provider, so it is safe
// to link them to an existing account with the same email (see linkAccount below).
if (enabledProviders.github) {
  providers.push(GitHub({ allowDangerousEmailAccountLinking: true }));
}
if (enabledProviders.google) {
  providers.push(Google({ allowDangerousEmailAccountLinking: true }));
}

providers.push(
  Credentials({
    credentials: { email: {}, password: {} },
    async authorize(raw) {
      const parsed = credentialsSchema.safeParse(raw);
      if (!parsed.success) return null;
      const { email, password } = parsed.data;

      const user = await db.user.findUnique({ where: { email } });
      if (!user?.passwordHash) {
        // Run a hash anyway so response time doesn't reveal whether the email exists.
        await bcrypt.compare(password, DUMMY_HASH);
        return null;
      }
      if (!(await bcrypt.compare(password, user.passwordHash))) return null;
      // Verification is only enforced when the app can actually send email.
      if (!user.emailVerified && emailEnabled()) throw new EmailNotVerified();

      return { id: user.id, email: user.email, name: user.name, image: user.image };
    },
  }),
);

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(db),
  // Credentials login requires JWT sessions.
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  trustHost: true,
  pages: { signIn: "/login", error: "/login" },
  providers,
  callbacks: {
    jwt({ token, user }) {
      if (user?.id) token.sub = user.id;
      return token;
    },
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      return session;
    },
  },
  events: {
    async linkAccount({ user }) {
      // An OAuth provider just proved ownership of this email. If the existing
      // account had an unverified password, drop it: someone else may have
      // registered that email to pre-hijack the account.
      if (!user.id) return;
      const existing = await db.user.findUnique({ where: { id: user.id } });
      if (existing && !existing.emailVerified) {
        await db.user.update({
          where: { id: user.id },
          data: { emailVerified: new Date(), passwordHash: null },
        });
      }
    },
  },
});
