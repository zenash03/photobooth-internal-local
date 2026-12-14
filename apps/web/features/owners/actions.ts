"use server";

import { revalidatePath } from "next/cache";
import { getDb, Prisma } from "@snap2snap/database";
import { hashPassword, randomToken } from "@snap2snap/security";
import { z } from "zod";
import { audit } from "@/lib/server/audit";
import { requireAdmin } from "@/lib/server/auth";

export type CreateOwnerState = {
  error: string | null;
  /** Shown once so the admin can pass it to the owner. */
  created: { organizationId: string; email: string; password: string } | null;
  /** Submitted values, so the form keeps them after an error (React resets forms after an action). */
  values: Record<string, string>;
};

function formValues(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of formData.entries()) if (typeof v === "string" && !k.startsWith("$")) out[k] = v;
  return out;
}

const input = z.object({
  organizationName: z.string().trim().min(1, "Enter the business name.").max(120),
  contactPhone: z.string().trim().max(40).optional(),
  ownerName: z.string().trim().min(1, "Enter the owner's name.").max(120),
  ownerEmail: z.string().trim().toLowerCase().email("Enter a valid email."),
  paymentMode: z.enum(["OWN", "CENTRAL"]),
});

export async function createOwner(_prev: CreateOwnerState, formData: FormData): Promise<CreateOwnerState> {
  const admin = await requireAdmin();
  const values = formValues(formData);
  const parsed = input.safeParse({
    organizationName: formData.get("organizationName"),
    contactPhone: formData.get("contactPhone") || undefined,
    ownerName: formData.get("ownerName"),
    ownerEmail: formData.get("ownerEmail"),
    paymentMode: formData.get("paymentMode"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input", created: null, values };
  const v = parsed.data;

  const password = randomToken(9); // 12 URL-safe chars; the owner should change it after first login
  const passwordHash = await hashPassword(password);
  try {
    const org = await getDb().organization.create({
      data: {
        name: v.organizationName,
        contactEmail: v.ownerEmail,
        contactPhone: v.contactPhone ?? null,
        paymentMode: v.paymentMode,
        users: { create: { email: v.ownerEmail, name: v.ownerName, passwordHash, role: "OWNER" } },
      },
    });
    await audit(admin, {
      action: "owner.create",
      targetType: "Organization",
      targetId: org.id,
      organizationId: org.id,
      details: { name: org.name, ownerEmail: v.ownerEmail, paymentMode: v.paymentMode },
    });
    revalidatePath("/owners");
    return { error: null, created: { organizationId: org.id, email: v.ownerEmail, password }, values: {} };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { error: "A user with this email already exists.", created: null, values };
    }
    throw err;
  }
}
