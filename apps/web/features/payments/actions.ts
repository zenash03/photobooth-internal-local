"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@snap2snap/database";
import { encryptSecret } from "@snap2snap/security";
import { z } from "zod";
import { audit } from "@/lib/server/audit";
import { requireUser, type CurrentUser } from "@/lib/server/auth";
import { checkServerKey, PaymentNotConfiguredError, secretsKey } from "@/lib/server/payments/midtrans";

export type PaymentSettingsState = { error: string | null; message: string | null; values: Record<string, string> };

/** Owners edit their own organization; admins edit any. */
async function targetOrg(user: CurrentUser, organizationId: string) {
  if (user.role !== "ADMIN" && user.organizationId !== organizationId) return null;
  return getDb().organization.findUnique({ where: { id: organizationId } });
}

const input = z.object({
  organizationId: z.string().uuid(),
  environment: z.enum(["SANDBOX", "PRODUCTION"]),
  paymentMode: z.enum(["OWN", "CENTRAL"]).optional(),
  serverKey: z
    .string()
    .trim()
    .max(200)
    .refine((k) => k === "" || /^[A-Za-z0-9_\-:]{10,}$/.test(k), "That does not look like a Midtrans server key.")
    .optional(),
});

export async function savePaymentSettings(_prev: PaymentSettingsState, formData: FormData): Promise<PaymentSettingsState> {
  const user = await requireUser();
  const values = { environment: String(formData.get("environment") ?? ""), paymentMode: String(formData.get("paymentMode") ?? "") };
  const parsed = input.safeParse({
    organizationId: formData.get("organizationId"),
    environment: formData.get("environment"),
    paymentMode: formData.get("paymentMode") || undefined,
    serverKey: formData.get("serverKey") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input", message: null, values };
  const v = parsed.data;
  const org = await targetOrg(user, v.organizationId);
  if (!org) return { error: "Not found.", message: null, values };

  // Only admins decide whose account guests pay into.
  const paymentMode = user.role === "ADMIN" && v.paymentMode ? v.paymentMode : org.paymentMode;
  const data: { midtransEnvironment: typeof v.environment; paymentMode: typeof paymentMode; midtransServerKeyEnc?: string; midtransServerKeyHint?: string } = {
    midtransEnvironment: v.environment,
    paymentMode,
  };

  let note = "Saved.";
  if (v.serverKey) {
    if (v.environment === "SANDBOX" && !v.serverKey.startsWith("SB-")) {
      return { error: "Sandbox server keys start with “SB-”. Pick Production if this is a production key.", message: null, values };
    }
    if (v.environment === "PRODUCTION" && v.serverKey.startsWith("SB-")) {
      return { error: "This is a sandbox key (it starts with “SB-”). Pick Sandbox, or enter the production key.", message: null, values };
    }
    const check = await checkServerKey({ serverKey: v.serverKey, environment: v.environment });
    if (!check.ok && check.message.startsWith("Midtrans rejected")) return { error: check.message, message: null, values };
    try {
      data.midtransServerKeyEnc = encryptSecret(v.serverKey, secretsKey());
    } catch (err) {
      if (err instanceof PaymentNotConfiguredError) {
        return { error: "The server cannot store keys yet (SECRETS_KEY is not set). Ask the admin.", message: null, values };
      }
      throw err;
    }
    data.midtransServerKeyHint = v.serverKey.slice(-4);
    note = check.ok ? "Saved. Midtrans accepted the key." : `Saved, but the key could not be checked: ${check.message}`;
  }

  await getDb().organization.update({ where: { id: org.id }, data });
  await audit(user, {
    action: "payments.settings",
    targetType: "Organization",
    targetId: org.id,
    organizationId: org.id,
    details: { environment: v.environment, paymentMode, keyChanged: Boolean(v.serverKey) },
  });
  revalidatePath("/settings");
  revalidatePath(`/owners/${org.id}`);
  return { error: null, message: note, values };
}

export async function removeServerKey(formData: FormData): Promise<void> {
  const user = await requireUser();
  const org = await targetOrg(user, String(formData.get("organizationId") ?? ""));
  if (!org) return;
  await getDb().organization.update({ where: { id: org.id }, data: { midtransServerKeyEnc: null, midtransServerKeyHint: null } });
  await audit(user, { action: "payments.key_removed", targetType: "Organization", targetId: org.id, organizationId: org.id });
  revalidatePath("/settings");
  revalidatePath(`/owners/${org.id}`);
}
