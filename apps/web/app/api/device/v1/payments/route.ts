import { createPaymentRequestSchema } from "@memori-abadi/contracts";
import { deviceJson, parseBody } from "@/lib/server/device-api";
import { deviceWithOrg, licenseBlock, paymentError } from "@/lib/server/payments/device-routes";
import { createPayment, toView } from "@/lib/server/payments/service";
import { clientIp, enforceRateLimit, rateLimitResponse } from "@/lib/server/rate-limit";

/** Start a QRIS payment for a guest. Idempotent on `reference`. */
export async function POST(request: Request): Promise<Response> {
  const auth = await deviceWithOrg(request);
  if ("response" in auth) return auth.response;
  const blocked = licenseBlock(auth.device.license);
  if (blocked) return blocked;

  const limited = await enforceRateLimit({
    bucket: "device-payment",
    key: `${auth.device.id}:${clientIp(request)}`,
    required: true,
  });
  if (!limited.ok) return rateLimitResponse(limited.retryAfterSec, "device");

  const parsed = await parseBody(request, createPaymentRequestSchema);
  if ("response" in parsed) return parsed.response;

  try {
    const payment = await createPayment(auth.device, parsed.data);
    return deviceJson(toView(payment), 201);
  } catch (err) {
    return paymentError(err);
  }
}
