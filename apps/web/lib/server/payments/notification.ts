import {
  credentialsForPayment,
  MidtransNotificationSignatureError,
  notificationSignatureMatches,
  type MidtransNotificationBody,
} from "./midtrans";
import { findPaymentByOrderId, refreshFromMidtrans, type PaymentMidtransPort } from "./service";

export type NotificationResult =
  | { http: 400; body: { error: string } }
  | { http: 403; body: { error: string } }
  | { http: 502; body: { error: string } }
  | { http: 200; body: { ignored: true } | { ok: true; status: string } };

function asOrderId(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value.slice(0, 64) : null;
}

/**
 * Midtrans HTTP notification. `order_id` locates the payment (including historical attempts).
 * Signature is checked with that payment's credential snapshot. Status is then re-fetched from
 * Midtrans — the body is never trusted as proof of PAID.
 */
export async function handleMidtransNotification(
  raw: unknown,
  port?: PaymentMidtransPort,
): Promise<NotificationResult> {
  if (!raw || typeof raw !== "object") return { http: 400, body: { error: "Body must be JSON" } };
  const body = raw as MidtransNotificationBody;
  const orderId = asOrderId(body.order_id);
  if (!orderId) return { http: 400, body: { error: "order_id missing" } };

  const payment = await findPaymentByOrderId(orderId);
  if (!payment) return { http: 200, body: { ignored: true } };

  let serverKey: string;
  try {
    serverKey = credentialsForPayment(payment).serverKey;
  } catch {
    return { http: 502, body: { error: "Could not verify with Midtrans" } };
  }

  if (!notificationSignatureMatches(body, serverKey)) {
    return { http: 403, body: { error: new MidtransNotificationSignatureError().message } };
  }

  try {
    const updated = await refreshFromMidtrans(payment, "notification", orderId, port);
    return { http: 200, body: { ok: true, status: updated.status } };
  } catch {
    return { http: 502, body: { error: "Could not verify with Midtrans" } };
  }
}
