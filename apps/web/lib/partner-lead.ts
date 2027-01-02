import { z } from "zod";

/** Rules and wording for people who ask for an account on the home page. No server or browser code here. */

export const LEAD_BOOTHS = ["0", "1", "2-4", "5+"] as const;
export type LeadBooths = (typeof LEAD_BOOTHS)[number];

export const LEAD_FIELDS = ["name", "business", "phone", "email", "city", "booths", "note"] as const;
export type LeadField = (typeof LEAD_FIELDS)[number];

/** How long a free trial can be, in days. The first one is the default. */
export const TRIAL_DAYS = [14, 7, 30] as const;

/**
 * Digits with country code, or null. Indonesian numbers may start with 0 or 8;
 * numbers from elsewhere need their + and country code.
 */
export function normalizePhone(raw: string): string | null {
  const text = raw.trim();
  if (!/^\+?[\d\s().-]+$/.test(text)) return null;
  let digits = text.replace(/\D/g, "");
  if (text.startsWith("+")) {
    // "+62 0812…" is a common slip.
    digits = digits.replace(/^620/, "62");
  } else if (digits.startsWith("0")) {
    digits = `62${digits.slice(1)}`;
  } else if (digits.startsWith("8")) {
    digits = `62${digits}`;
  }
  return /^[1-9]\d{8,14}$/.test(digits) ? digits : null;
}

const line = (max: number) =>
  z
    .string()
    .transform((s) => s.replace(/\s+/g, " ").trim())
    .pipe(z.string().min(2).max(max));

export const leadInput = z.object({
  name: line(80),
  business: line(80),
  phone: z
    .string()
    .max(40)
    .transform((s, ctx) => {
      const phone = normalizePhone(s);
      if (phone) return phone;
      ctx.addIssue({ code: "custom", message: "phone" });
      return z.NEVER;
    }),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  city: line(80),
  booths: z.enum(LEAD_BOOTHS),
  note: z.string().trim().max(1000),
});
export type LeadInput = z.infer<typeof leadInput>;

/** The end (23:59:59 in Jakarta) of the day `days` from now: license dates always end on a WIB day. */
export function trialEnd(days: number, now = new Date()): Date {
  const WIB = 7 * 3600_000;
  const day = new Date(now.getTime() + WIB + days * 86400_000).toISOString().slice(0, 10);
  return new Date(`${day}T23:59:59+07:00`);
}

export function whatsappUrl(phone: string, text?: string): string {
  return `https://wa.me/${phone}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

/** What our team sends after approving: the account link, and the trial key when there is one. */
export function welcomeMessage(input: {
  locale: string;
  name: string;
  businessName: string;
  invitationUrl: string | null;
  email: string;
  trial: { key: string; days: number; endsAt: Date } | null;
}): string {
  const id = input.locale !== "en";
  const until = input.trial
    ? new Intl.DateTimeFormat(id ? "id-ID" : "en-GB", { dateStyle: "long", timeZone: "Asia/Jakarta" }).format(input.trial.endsAt)
    : "";
  const parts = id
    ? [
        `Halo ${input.name}, akun MemoriAbadi untuk ${input.businessName} sudah siap.`,
        input.invitationUrl && `Buka link ini dalam 72 jam untuk mengaktifkan akun dengan email ${input.email}:\n${input.invitationUrl}`,
        input.trial && `Kunci lisensi coba gratis ${input.trial.days} hari untuk satu booth, berlaku sampai ${until}:\n${input.trial.key}`,
        input.trial && "Masukkan kuncinya di aplikasi Photobox. Cara memasangnya ada di menu Download app setelah masuk.",
      ]
    : [
        `Hi ${input.name}, the MemoriAbadi account for ${input.businessName} is ready.`,
        input.invitationUrl && `Open this link within 72 hours to activate the account for ${input.email}:\n${input.invitationUrl}`,
        input.trial && `License key for a free ${input.trial.days}-day trial on one booth, valid until ${until}:\n${input.trial.key}`,
        input.trial && "Type the key into the Photobox app. The install steps are under Download app after you sign in.",
      ];
  return parts.filter(Boolean).join("\n\n");
}
