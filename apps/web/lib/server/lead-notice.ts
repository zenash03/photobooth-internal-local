import { whatsappUrl } from "../partner-lead";
import type { MailMessage } from "./mail";

export type LeadNotice = {
  name: string;
  businessName: string;
  phone: string;
  email: string;
  city: string;
  booths: string;
  note: string | null;
};

/** PARTNER_LEADS_EMAIL (comma separated), or every platform admin when it is empty. */
export function leadRecipients(configured: string | undefined, adminEmails: string[]): string[] {
  const own = (configured ?? "").split(",").map((e) => e.trim()).filter((e) => e.includes("@"));
  return [...new Set(own.length ? own : adminEmails)];
}

export function leadMessage(lead: LeadNotice, to: string[], adminUrl: string | null): MailMessage {
  return {
    to,
    subject: `New partner request: ${lead.businessName}, ${lead.city}`,
    text: [
      `${lead.name} asked for an account on the home page.`,
      "",
      `Business: ${lead.businessName}`,
      `City: ${lead.city}`,
      `Booths now: ${lead.booths}`,
      `Email: ${lead.email}`,
      `WhatsApp: +${lead.phone} (${whatsappUrl(lead.phone)})`,
      ...(lead.note ? ["", lead.note] : []),
      ...(adminUrl ? ["", `Answer it here: ${adminUrl}`] : []),
    ].join("\n"),
  };
}
