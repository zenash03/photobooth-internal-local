"use server";

import { redirect } from "next/navigation";
import { PUBLIC_ORGANIZATION_CREATION_ENABLED } from "@memori-abadi/auth";
import { getPrisma, Prisma } from "@memori-abadi/database";
import { z } from "zod";
import { audit } from "@/lib/server/audit";
import { requireViewer } from "@/lib/server/tenant";
import { SLUG_RE, slugify } from "./slug";

export type CreateTenantState = { error: string | null; values: { name?: string; slug?: string; phone?: string } };

const input = z.object({
  name: z.string().trim().min(2, "Enter your business name.").max(80),
  slug: z.string().trim().toLowerCase().regex(SLUG_RE, "Use 3–40 lowercase letters, numbers or dashes.").optional(),
  phone: z.string().trim().max(30).optional(),
});

/**
 * Create a tenant. Public self-serve creation stays disabled; only platform admins may create
 * additional organizations (aligned with PUBLIC_ORGANIZATION_CREATION_ENABLED / bootstrap CLI).
 */
export async function createTenant(_prev: CreateTenantState, formData: FormData): Promise<CreateTenantState> {
  const viewer = await requireViewer();
  if (!PUBLIC_ORGANIZATION_CREATION_ENABLED && !viewer.isPlatformAdmin) {
    return {
      error: "Business creation is disabled. Ask the MemoriAbadi team to set up your organization.",
      values: {
        name: String(formData.get("name") ?? ""),
        slug: String(formData.get("slug") ?? ""),
        phone: String(formData.get("phone") ?? ""),
      },
    };
  }

  const values = {
    name: String(formData.get("name") ?? ""),
    slug: String(formData.get("slug") ?? ""),
    phone: String(formData.get("phone") ?? ""),
  };
  const parsed = input.safeParse({
    name: values.name,
    slug: values.slug || slugify(values.name) || undefined,
    phone: values.phone || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input", values };
  const slug = parsed.data.slug ?? slugify(parsed.data.name);
  if (!SLUG_RE.test(slug) || ["admin", "new", "api"].includes(slug)) {
    return { error: "Choose another web address.", values };
  }

  try {
    const org = await getPrisma().organization.create({
      data: {
        name: parsed.data.name,
        slug,
        contactPhone: parsed.data.phone ?? null,
        members: { create: { userId: viewer.id, role: "OWNER" } },
      },
    });
    await audit(viewer, { action: "tenant.create", targetType: "Organization", targetId: org.id, organizationId: org.id, details: { slug } });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { error: `The address “${slug}” is taken. Pick another one.`, values: { ...values, slug } };
    }
    throw err;
  }
  redirect(`/t/${slug}`);
}
