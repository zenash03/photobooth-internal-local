import "server-only";
import { getPrisma } from "@memori-abadi/database";
import { authenticateDevice, deviceError } from "@/lib/server/device-api";
import { licenseState } from "@/lib/server/licenses";
import { describeMidtransFailure, MidtransError, PaymentNotConfiguredError, PaymentQrUnavailableError } from "./midtrans";
import { PaymentConflictError } from "./payment-retry";
import { classifyPhotoboxForPayments } from "./device-payment-auth";
import { PricingError } from "@/lib/server/pricing/errors";

/** Authenticated, bound device with its organization, or an error Response. */
export async function deviceWithOrg(request: Request) {
  const device = await authenticateDevice(request);
  const gate = classifyPhotoboxForPayments(device);
  if (gate === "unauthorized") return { response: deviceError(401, "UNAUTHORIZED", "Unknown device token") };
  if (gate === "unbound" || !device?.license) {
    return { response: deviceError(401, "DEVICE_UNBOUND", "This PC has no license assigned.") };
  }
  const organization = await getPrisma().organization.findUniqueOrThrow({ where: { id: device.organizationId } });
  return { device: { ...device, license: device.license, organization } };
}

/** Expiration and disable are warnings, not payment/session shutdowns. Unbound is handled by deviceWithOrg. */
export function licenseBlock(license: Parameters<typeof licenseState>[0]): Response | null {
  void license;
  return null;
}

export function paymentError(err: unknown): Response {
  if (err instanceof PricingError) {
    return deviceError(err.status, err.code, err.message);
  }
  if (err instanceof PaymentConflictError) {
    return deviceError(409, "BAD_REQUEST", err.message);
  }
  if (err instanceof PaymentNotConfiguredError) {
    return deviceError(503, "PAYMENT_NOT_CONFIGURED", "Payments are not set up for this booth yet. Use a voucher.");
  }
  if (err instanceof PaymentQrUnavailableError) {
    return deviceError(502, "PAYMENT_PROVIDER_ERROR", "The payment provider did not return a QRIS code. Try again or use a voucher.");
  }
  if (err instanceof MidtransError) {
    console.error("[payments] Midtrans error", describeMidtransFailure(err));
    return deviceError(502, "PAYMENT_PROVIDER_ERROR", "The payment provider did not accept the request. Try again or use a voucher.");
  }
  if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
    return deviceError(502, "PAYMENT_PROVIDER_ERROR", "The payment provider did not answer in time. Try again.");
  }
  throw err;
}
