import "server-only";
import { getPrisma } from "@snap2snap/database";
import { authenticateDevice, deviceError } from "@/lib/server/device-api";
import { licenseState } from "@/lib/server/licenses";
import { MidtransError, PaymentNotConfiguredError } from "./midtrans";

/** Authenticated, bound device with its organization, or an error Response. */
export async function deviceWithOrg(request: Request) {
  const device = await authenticateDevice(request);
  if (!device) return { response: deviceError(401, "UNAUTHORIZED", "Unknown device token") };
  if (!device.license) {
    return { response: deviceError(401, "DEVICE_UNBOUND", "This PC is no longer bound to a license. Activate again.") };
  }
  const organization = await getPrisma().organization.findUniqueOrThrow({ where: { id: device.organizationId } });
  return { device: { ...device, license: device.license, organization } };
}

export function licenseBlock(license: Parameters<typeof licenseState>[0]): Response | null {
  const state = licenseState(license);
  if (state.status === "disabled") return deviceError(403, "LICENSE_DISABLED", state.message ?? "License disabled");
  if (state.status === "expired") return deviceError(403, "LICENSE_EXPIRED", state.message ?? "License expired");
  return null;
}

export function paymentError(err: unknown): Response {
  if (err instanceof PaymentNotConfiguredError) {
    return deviceError(503, "PAYMENT_NOT_CONFIGURED", "Payments are not set up for this booth yet. Use a voucher.");
  }
  if (err instanceof MidtransError) {
    console.error("[payments] Midtrans error", err.statusCode, err.message);
    return deviceError(502, "PAYMENT_PROVIDER_ERROR", "The payment provider did not accept the request. Try again or use a voucher.");
  }
  if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
    return deviceError(502, "PAYMENT_PROVIDER_ERROR", "The payment provider did not answer in time. Try again.");
  }
  throw err;
}
