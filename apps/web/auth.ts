import { getPooledDatabaseUrl } from "@memori-abadi/database/env";
import {
  allowOAuthSignIn,
  disableAdapterUserCreation,
  verifyUserCredentials,
} from "@memori-abadi/auth";
import { getPrisma } from "@memori-abadi/database";
import { PrismaAdapter } from "@auth/prisma-adapter";
import NextAuth from "next-auth";
import type { AdapterAccount } from "next-auth/adapters";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";

function readEnv(name: string): string | undefined {
  const value = process.env[name];
  if (value && value.length > 0) {
    return value;
  }
  return undefined;
}

function googleCredentials():
  | { clientId: string; clientSecret: string }
  | undefined {
  getPooledDatabaseUrl();
  const clientId = readEnv("AUTH_GOOGLE_ID") ?? readEnv("GOOGLE_CLIENT_ID");
  const clientSecret =
    readEnv("AUTH_GOOGLE_SECRET") ?? readEnv("GOOGLE_CLIENT_SECRET");

  if (!clientId || !clientSecret) {
    return undefined;
  }

  return { clientId, clientSecret };
}

export function isGoogleAuthConfigured(): boolean {
  return readEnv("AUTH_SECRET") !== undefined && googleCredentials() !== undefined;
}

function createAuthAdapter() {
  const prisma = getPrisma();
  const adapter = PrismaAdapter(prisma);
  return disableAdapterUserCreation({
    ...adapter,
    async getUserByAccount(
      providerAccount: Pick<AdapterAccount, "provider" | "providerAccountId">,
    ) {
      const account = await prisma.account.findFirst({
        where: {
          provider: providerAccount.provider,
          providerAccountId: providerAccount.providerAccountId,
        },
        include: { user: true },
      });
      return account?.user ?? null;
    },
  });
}

export const { handlers, auth, signIn, signOut } = NextAuth(() => {
  const authUrl = readEnv("AUTH_URL") ?? "http://localhost:3000";
  const google = googleCredentials();

  return {
    adapter: createAuthAdapter(),
    session: { strategy: "jwt" as const },
    trustHost: true,
    useSecureCookies: authUrl.startsWith("https://"),
    pages: {
      signIn: "/login",
      error: "/login",
    },
    providers: [
      ...(google
        ? [
            Google({
              ...google,
              allowDangerousEmailAccountLinking: false,
            }),
          ]
        : []),
      Credentials({
        credentials: {
          email: { label: "Email", type: "email" },
          password: { label: "Password", type: "password" },
        },
        async authorize(credentials) {
          const user = await verifyUserCredentials(
            credentials?.email,
            credentials?.password,
          );
          if (!user) {
            return null;
          }
          return {
            id: user.id,
            email: user.email,
            name: user.name,
            image: user.image,
          };
        },
      }),
    ],
    callbacks: {
      async signIn({ user, account }) {
        if (account?.provider === "credentials") {
          return true;
        }
        return allowOAuthSignIn({ email: user.email ?? null });
      },
      jwt({ token, user }) {
        if (user?.id) {
          token.sub = user.id;
        }
        return token;
      },
      session({ session, token }) {
        if (session.user && token.sub) {
          session.user.id = token.sub;
        }
        return session;
      },
      redirect({ url, baseUrl }) {
        if (url.startsWith("/")) {
          return `${baseUrl}${url}`;
        }
        try {
          if (new URL(url).origin === baseUrl) {
            return url;
          }
        } catch {
          return baseUrl;
        }
        return baseUrl;
      },
    },
  };
});
