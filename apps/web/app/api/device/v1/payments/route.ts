import { createPaymentRequestSchema } from "@snap2snap/contracts";
import { deviceJson, parseBody } from "@/lib/server/device-api";
import { deviceWithOrg, licenseBlock, paymentError } from "@/lib/server/payments/device-routes";
import { createPayment, toView } from "@/lib/server/payments/service";

/** Start a QRIS payment for a guest. Idempotent on `reference`. */
export async function POST(request: Request): Promise<Response> {
  const auth = await deviceWithOrg(request);
  if ("response" in auth) return auth.response;
  const blocked = licenseBlock(auth.device.license);
  if (blocked) return blocked;

  const parsed = await parseBody(request, createPaymentRequestSchema);
  if ("response" in parsed) return parsed.response;

  try {
    const payment = await createPayment(auth.device, parsed.data);
    return deviceJson(toView(payment), 201);
  } catch (err) {
    return paymentError(err);
  }
}
