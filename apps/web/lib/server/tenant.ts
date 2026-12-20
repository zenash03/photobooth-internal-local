import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { getPrisma, type OrganizationMemberRole } from "@memori-abadi/database";
import { auth } from "@/auth";

export type Viewer = {
  id: string;
  email: string;
  name: string | null;
  isPlatformAdmin: boolean;
  tenants: Array<{ id: string; name: string; slug: string; role: OrganizationMemberRole }>;
};

/** The signed-in user with their tenants, or null. Cached per request. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  // Auth.js reads random values before it reads cookies; wait for the request so prerendering stops here.
  await connection();
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return null;
  const user = await getPrisma().user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      isPlatformAdmin: true,
      memberships: {
        select: { role: true, organization: { select: { id: true, name: true, slug: true } } },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    isPlatformAdmin: user.isPlatformAdmin,
    tenants: user.memberships.map((m) => ({ ...m.organization, role: m.role })),
  };
});

export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  return viewer;
}

const PLATFORM_ADMIN_GATE_MS = 8_000;

export async function requirePlatformAdmin(): Promise<Viewer> {
  const viewer = await Promise.race([
    getViewer(),
    new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), PLATFORM_ADMIN_GATE_MS);
    }),
  ]);
  if (!viewer) {
    redirect("/");
  }
  if (!viewer.isPlatformAdmin) {
    redirect("/dashboard");
  }
  return viewer;
}

/** "PLATFORM" = a Snap2Snap admin looking at a tenant they are not a member of. */
export type TenantRole = OrganizationMemberRole | "PLATFORM";

export type TenantContext = {
  viewer: Viewer;
  tenant: { id: string; name: string; slug: string };
  role: TenantRole;
};

/** The tenant in the URL if the signed-in viewer may see it, else null (for route handlers). */
export const findTenant = cache(async (slug: string): Promise<TenantContext | null> => {
  const viewer = await getViewer();
  if (!viewer) return null;
  const own = viewer.tenants.find((t) => t.slug === slug);
  if (own) return { viewer, tenant: { id: own.id, name: own.name, slug: own.slug }, role: own.role };
  if (viewer.isPlatformAdmin) {
    const org = await getPrisma().organization.findUnique({ where: { slug }, select: { id: true, name: true, slug: true } });
    if (org) return { viewer, tenant: org, role: "PLATFORM" };
  }
  return null;
});

/** The tenant in the URL, if the viewer may see it. Signed out → /login; unknown or forbidden → 404. */
export const requireTenant = cache(async (slug: string): Promise<TenantContext> => {
  await requireViewer();
  const ctx = await findTenant(slug);
  if (!ctx) notFound();
  return ctx;
});

/** Owners, admins and platform admins can change tenant settings; operators and viewers only look. */
export function canManage(role: TenantRole): boolean {
  return role === "OWNER" || role === "ADMIN" || role === "PLATFORM";
}

export function roleLabel(role: TenantRole): string {
  return { OWNER: "Owner", ADMIN: "Admin", OPERATOR: "Operator", VIEWER: "Viewer", PLATFORM: "Platform admin" }[role];
}

/** Where to send a viewer after sign-in. */
export function homePath(viewer: Viewer): string {
  const first = viewer.tenants[0];
  if (first) return `/t/${first.slug}`;
  return viewer.isPlatformAdmin ? "/admin" : "/onboarding";
}
