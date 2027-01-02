"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { getPrisma } from "@memori-abadi/database";
import { LEAD_FIELDS, leadInput, type LeadField } from "@/lib/partner-lead";
import { publicAppBaseUrl } from "@/lib/server/gallery-email/public-url";
import { leadMessage, leadRecipients } from "@/lib/server/lead-notice";
import { sendMail } from "@/lib/server/mail";
import { enforceRateLimit } from "@/lib/server/rate-limit";

export type LeadFormState = {
  error: LeadField | "busy" | "failed" | null;
  sent: { name: string; phone: string } | null;
  values: Partial<Record<LeadField, string>>;
};

/** Unanswered requests kept per email address; more than this are accepted silently and dropped. */
const MAX_OPEN_PER_EMAIL = 3;

/** The form on the public home page. Anyone can call this, so it only ever stores a request. */
export async function requestAccount(_prev: LeadFormState, formData: FormData): Promise<LeadFormState> {
  const values = Object.fromEntries(LEAD_FIELDS.map((f) => [f, String(formData.get(f) ?? "").slice(0, 1200)])) as Record<LeadField, string>;
  const parsed = leadInput.safeParse(values);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return { error: LEAD_FIELDS.find((f) => f === field) ?? "failed", sent: null, values };
  }
  const { business, ...rest } = parsed.data;
  const sent = { name: rest.name, phone: rest.phone };
  // People never see this field; form-filling bots do.
  if (String(formData.get("website") ?? "")) return { error: null, sent, values: {} };

  const hdrs = await headers();
  const ip = (hdrs.get("x-forwarded-for")?.split(",")[0]?.trim() || hdrs.get("x-real-ip") || "unknown").slice(0, 128);
  const limited = await enforceRateLimit({ bucket: "partner-lead", key: ip });
  if (!limited.ok) return { error: "busy", sent: null, values };

  try {
    const db = getPrisma();
    const open = await db.partnerLead.count({ where: { email: rest.email, status: { in: ["NEW", "CONTACTED"] } } });
    if (open >= MAX_OPEN_PER_EMAIL) return { error: null, sent, values: {} };
    const lead = await db.partnerLead.create({
      data: { ...rest, businessName: business, note: rest.note || null, locale: formData.get("locale") === "en" ? "en" : "id" },
    });
    after(async () => {
      try {
        const admins = await db.user.findMany({ where: { isPlatformAdmin: true }, select: { email: true } });
        const to = leadRecipients(process.env["PARTNER_LEADS_EMAIL"], admins.map((a) => a.email));
        const adminUrl = process.env["PUBLIC_BASE_URL"] ? `${publicAppBaseUrl()}/admin/leads` : null;
        const result = await sendMail(leadMessage(lead, to, adminUrl));
        if (!result.ok) console.warn(`[partner-lead] email for ${lead.id} not sent: ${result.error}`);
      } catch (err) {
        console.warn(`[partner-lead] email for ${lead.id} not sent:`, err instanceof Error ? err.message : err);
      }
    });
    return { error: null, sent, values: {} };
  } catch (err) {
    console.error("[partner-lead] could not save:", err instanceof Error ? err.message : err);
    return { error: "failed", sent: null, values };
  }
}
