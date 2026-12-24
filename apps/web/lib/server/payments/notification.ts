import { randomUUID } from "node:crypto";
import {
  credentialsForPayment,
  notificationHmacCandidates,
  notificationSignatureMatchesAny,
  type MidtransNotificationBody,
  type NotificationHmacSource,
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

function logNotification(fields: Record<string, unknown>): void {
  console.info("[payments] midtrans notification", fields);
}

/** Same acknowledgment for unknown orders and unverified notifications. Does not change payment state. */
function ignoredAck(): NotificationResult {
  return { http: 200, body: { ignored: true } };
}

/**
 * Midtrans HTTP notification. `order_id` locates the payment (including historical attempts).
 * HMAC accepts current, snapshot, and unexpired previous Signature Secrets. Legacy Server Key
 * HMAC is used only for payments flagged `midtransLegacyServerKeyHmac`.
 * Status is then re-fetched from Midtrans — the body is never trusted as proof of PAID.
 */
export async function handleMidtransNotification(
  raw: unknown,
  port?: PaymentMidtransPort,
): Promise<NotificationResult> {
  const correlationId = randomUUID();
  const receivedAt = new Date().toISOString();
  if (!raw || typeof raw !== "object") {
    logNotification({ correlationId, receivedAt, signatureValid: false, reason: "non_json" });
    return { http: 400, body: { error: "Body must be JSON" } };
  }
  const body = raw as MidtransNotificationBody;
  const orderId = asOrderId(body.order_id);
  if (!orderId) {
    logNotification({ correlationId, receivedAt, signatureValid: false, reason: "missing_order_id" });
    return { http: 400, body: { error: "order_id missing" } };
  }

  const payment = await findPaymentByOrderId(orderId);
  if (!payment) {
    logNotification({ correlationId, receivedAt, orderId, signatureValid: null, ignored: true });
    return ignoredAck();
  }

  const previousStatus = payment.status;
  let hmacSource: NotificationHmacSource | null = null;
  try {
    // Load Server Key credentials so a missing OWN snapshot still fails closed before HMAC.
    credentialsForPayment(payment, payment.organization);
    const candidates = notificationHmacCandidates(payment, payment.organization);
    if (candidates.length === 0) {
      logNotification({
        correlationId,
        receivedAt,
        orderId,
        paymentId: payment.id,
        previousStatus,
        signatureValid: false,
        hmacSource: null,
        statusFetch: "credentials_failed",
      });
      return ignoredAck();
    }
    const match = notificationSignatureMatchesAny(body, candidates);
    hmacSource = match.source;
    if (!match.matched) {
      logNotification({
        correlationId,
        receivedAt,
        orderId,
        paymentId: payment.id,
        previousStatus,
        signatureValid: false,
        hmacSource: null,
        candidateCount: candidates.length,
      });
      return ignoredAck();
    }
  } catch (err) {
    logNotification({
      correlationId,
      receivedAt,
      orderId,
      paymentId: payment.id,
      previousStatus,
      signatureValid: false,
      hmacSource,
      statusFetch: "credentials_failed",
      error: err instanceof Error ? err.name : "unknown",
    });
    return ignoredAck();
  }

  try {
    const updated = await refreshFromMidtrans(payment, "notification", orderId, port);
    logNotification({
      correlationId,
      receivedAt,
      orderId,
      paymentId: payment.id,
      previousStatus,
      resultingStatus: updated.status,
      signatureValid: true,
      hmacSource,
      statusFetch: "ok",
    });
    return { http: 200, body: { ok: true, status: updated.status } };
  } catch (err) {
    logNotification({
      correlationId,
      receivedAt,
      orderId,
      paymentId: payment.id,
      previousStatus,
      signatureValid: true,
      hmacSource,
      statusFetch: "failed",
      error: err instanceof Error ? err.name : "unknown",
    });
    return { http: 502, body: { error: "Could not verify with Midtrans" } };
  }
}
