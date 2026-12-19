import { findPaymentByOrderId, refreshFromMidtrans } from "@/lib/server/payments/service";
import { clientIp, enforceRateLimit, rateLimitResponse } from "@/lib/server/rate-limit";

/**
 * Midtrans HTTP notification. The body is only used to find the order: the status is then fetched
 * from Midtrans with the matching payment's stored credentials, so a forged notification cannot
 * mark anything as paid. Historical order ids (retries) still resolve to the same payment.
 * Unknown orders (other systems sharing the account) are acknowledged and ignored.
 */
export async function POST(request: Request): Promise<Response> {
  let body: { order_id?: unknown };
  try {
    body = (await request.json()) as { order_id?: unknown };
  } catch {
    return Response.json({ error: "Body must be JSON" }, { status: 400 });
  }
  const orderId = typeof body.order_id === "string" ? body.order_id.slice(0, 64) : null;
  if (!orderId) return Response.json({ error: "order_id missing" }, { status: 400 });

  const limited = await enforceRateLimit({
    bucket: "midtrans-webhook",
    key: `${clientIp(request)}:${orderId}`,
    required: false,
  });
  if (!limited.ok) return rateLimitResponse(limited.retryAfterSec, "http");

  const payment = await findPaymentByOrderId(orderId);
  if (!payment) return Response.json({ ignored: true });

  try {
    const updated = await refreshFromMidtrans(payment, "notification", orderId);
    return Response.json({ ok: true, status: updated.status });
  } catch (err) {
    console.error(`[payments] notification for ${orderId} could not be verified`, err);
    // Non-2xx makes Midtrans retry later.
    return Response.json({ error: "Could not verify with Midtrans" }, { status: 502 });
  }
}
