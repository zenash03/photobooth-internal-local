import { handleMidtransNotification } from "@/lib/server/payments/notification";
import { clientIp, enforceRateLimit, rateLimitResponse } from "@/lib/server/rate-limit";

/**
 * Midtrans HTTP notification. Signature is verified with the payment's stored credentials, then
 * status is re-fetched from Midtrans so a forged body cannot mark anything as paid.
 */
export async function POST(request: Request): Promise<Response> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json({ error: "Body must be JSON" }, { status: 400 });
  }

  const orderId =
    raw && typeof raw === "object" && "order_id" in raw && typeof (raw as { order_id: unknown }).order_id === "string"
      ? (raw as { order_id: string }).order_id.slice(0, 64)
      : "unknown";

  const limited = await enforceRateLimit({
    bucket: "midtrans-webhook",
    key: `${clientIp(request)}:${orderId}`,
    required: false,
  });
  if (!limited.ok) return rateLimitResponse(limited.retryAfterSec, "http");

  const result = await handleMidtransNotification(raw);
  return Response.json(result.body, { status: result.http });
}
