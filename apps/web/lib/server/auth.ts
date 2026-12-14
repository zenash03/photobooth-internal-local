import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb, type Role } from "@snap2snap/database";
import { randomToken, sha256 } from "@snap2snap/security";
import { SESSION_COOKIE, SESSION_TTL_DAYS } from "./config";

export type CurrentUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  organizationId: string | null;
  organizationName: string | null;
};

/**
 * Secure cookies are only sent over https. On by default in production; set COOKIE_SECURE=false
 * to sign in over plain http (local Docker, LAN). Behind an https proxy keep it on.
 */
function cookieSecure(): boolean {
  const v = process.env["COOKIE_SECURE"];
  if (v === "true" || v === "false") return v === "true";
  return process.env.NODE_ENV === "production";
}

export async function createSession(userId: string): Promise<void> {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 86400_000);
  const db = getDb();
  await db.session.create({ data: { tokenHash: sha256(token), userId, expiresAt } });
  await db.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: cookieSecure(),
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await getDb().session.deleteMany({ where: { tokenHash: sha256(token) } });
  }
  jar.delete(SESSION_COOKIE);
}

/** The signed-in user for this request, or null. Deduplicated per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await getDb().session.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: { include: { organization: true } } },
  });
  if (!session || session.expiresAt <= new Date() || !session.user.isActive) return null;
  const { user } = session;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    organizationId: user.organizationId,
    organizationName: user.organization?.name ?? null,
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/dashboard");
  return user;
}

/** Prisma `where` fragment limiting an owner to their own organization (admins see all). */
export function orgScope(user: CurrentUser): { organizationId?: string } {
  if (user.role === "ADMIN") return {};
  // An owner without an organization should see nothing.
  return { organizationId: user.organizationId ?? "__none__" };
}
