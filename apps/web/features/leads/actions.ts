"use server";

import { revalidatePath } from "next/cache";
import { createOrganizationInvitation } from "@memori-abadi/auth";
import { getPrisma, Prisma } from "@memori-abadi/database";
import { generateLicenseKey, hashLicenseKey, licenseKeyHint } from "@memori-abadi/security";
import { z } from "zod";
import { SLUG_RE, slugify } from "@/features/tenants/slug";
import { TRIAL_DAYS, trialEnd, welcomeMessage } from "@/lib/partner-lead";
import { audit } from "@/lib/server/audit";
import { publicAppBaseUrl } from "@/lib/server/gallery-email/public-url";
import { requirePlatformAdmin } from "@/lib/server/tenant";

export type ApproveState = {
  error: string | null;
  /** Shown once: it holds the invitation link and the license key, and neither is stored. */
  done: { businessName: string; slug: string; phone: string; message: string; warning: string | null } | null;
};

const OPEN = ["NEW", "CONTACTED"] as const;
const RESERVED = ["admin", "new", "api"];

async function freeSlug(businessName: string): Promise<string> {
  const plain = slugify(businessName);
  const base = SLUG_RE.test(plain) && plain.length >= 3 && !RESERVED.includes(plain) ? plain : `studio-${plain}`.replace(/-+$/, "").slice(0, 36);
  const taken = new Set(
    (await getPrisma().organization.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } })).map((o) => o.slug),
  );
  if (!taken.has(base)) return base;
  const stem = base.slice(0, 35).replace(/-+$/, "");
  let n = 2;
  while (taken.has(`${stem}-${n}`)) n += 1;
  return `${stem}-${n}`;
}

/** Create the business, its trial license and the owner's invitation from one request. */
export async function approveLead(formData: FormData): Promise<ApproveState> {
  const viewer = await requirePlatformAdmin();
  const input = z
    .object({ leadId: z.uuid(), trial: z.coerce.number().refine((d) => d === 0 || (TRIAL_DAYS as readonly number[]).includes(d)) })
    .safeParse({ leadId: formData.get("leadId"), trial: formData.get("trial") ?? "" });
  if (!input.success) return { error: "Choose a trial length.", done: null };
  let baseUrl: string;
  try {
    baseUrl = publicAppBaseUrl();
  } catch {
    return { error: "Set PUBLIC_BASE_URL on the server first. The invitation link needs the site's address.", done: null };
  }

  const db = getPrisma();
  const lead = await db.partnerLead.findUnique({ where: { id: input.data.leadId } });
  if (!lead) return { error: "This request no longer exists.", done: null };

  const days = input.data.trial;
  const trial = days ? { key: generateLicenseKey(), days, endsAt: trialEnd(days) } : null;
  const slug = await freeSlug(lead.businessName);
  let created: { organizationId: string; licenseId: string | null } | null;
  try {
    created = await db.$transaction(async (tx) => {
      // Claim it first, so two people pressing Approve cannot create the business twice.
      const claimed = await tx.partnerLead.updateMany({
        where: { id: lead.id, status: { in: [...OPEN] } },
        data: { status: "APPROVED", decidedAt: new Date() },
      });
      if (claimed.count !== 1) return null;
      const org = await tx.organization.create({ data: { name: lead.businessName, slug, contactPhone: `+${lead.phone}` } });
      const license = trial
        ? await tx.license.create({
            data: {
              organizationId: org.id,
              label: `Free trial, ${trial.days} days`,
              keyHash: hashLicenseKey(trial.key)!,
              keyHint: licenseKeyHint(trial.key),
              type: "EXPIRING",
              expiresAt: trial.endsAt,
            },
          })
        : null;
      await tx.partnerLead.update({ where: { id: lead.id }, data: { organizationId: org.id } });
      return { organizationId: org.id, licenseId: license?.id ?? null };
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { error: "Another business took that web address just now. Press Approve again.", done: null };
    }
    throw err;
  }
  if (!created) return { error: "Someone already answered this request. Reload the page to see it.", done: null };

  let invitationUrl: string | null = null;
  try {
    const invite = await createOrganizationInvitation({
      organizationId: created.organizationId,
      actorUserId: viewer.id,
      actorRole: "PLATFORM",
      email: lead.email,
      role: "OWNER",
      publicBaseUrl: baseUrl,
    });
    invitationUrl = invite.invitationUrl;
  } catch (err) {
    console.error(`[partner-lead] invitation for ${lead.id} failed:`, err instanceof Error ? err.message : err);
  }
  await audit(viewer, {
    action: "lead.approve",
    targetType: "PartnerLead",
    targetId: lead.id,
    organizationId: created.organizationId,
    details: { slug, trialDays: days, licenseId: created.licenseId, invited: Boolean(invitationUrl) },
  });
  revalidatePath("/admin", "layout");
  return {
    error: null,
    done: {
      businessName: lead.businessName,
      slug,
      phone: lead.phone,
      warning: invitationUrl ? null : "The business was created, but the owner's invitation link was not. Invite them as Owner from the business's Settings page.",
      message: welcomeMessage({ locale: lead.locale, name: lead.name, businessName: lead.businessName, email: lead.email, invitationUrl, trial }),
    },
  };
}

/** Mark an open request as contacted or declined, or open a declined one again. */
export async function setLeadStatus(formData: FormData): Promise<void> {
  const viewer = await requirePlatformAdmin();
  const input = z.object({ leadId: z.uuid(), status: z.enum(["NEW", "CONTACTED", "DECLINED"]) }).safeParse({
    leadId: formData.get("leadId"),
    status: formData.get("status"),
  });
  if (!input.success) return;
  const { leadId, status } = input.data;
  const changed = await getPrisma().partnerLead.updateMany({
    where: { id: leadId, status: { not: "APPROVED" } },
    data: { status, decidedAt: status === "DECLINED" ? new Date() : null },
  });
  if (changed.count) await audit(viewer, { action: `lead.${status.toLowerCase()}`, targetType: "PartnerLead", targetId: leadId });
  revalidatePath("/admin/leads");
}
