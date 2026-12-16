import "server-only";
import { PAYMENT_EXPIRY_MINUTES, type CreatePaymentRequest, type PaymentView } from "@snap2snap/contracts";
import { getPrisma, Prisma, type Photobox, type Organization, type Payment } from "@snap2snap/database";
import {
  cancelTransaction,
  chargeQris,
  credentialsFor,
  getStatus,
  MidtransError,
  newOrderId,
  type MidtransCredentials,
  type MidtransTransaction,
} from "./midtrans";
import {
  classifyChargeFailure,
  isChargeRetryable,
  isProviderNotFound,
  providerBlocksNewCharge,
  shouldReturnExistingPayment,
} from "./payment-retry";
import { mapMidtransStatus, nextStatus, type PaymentStatusName } from "./status-rules";

export function toView(p: Payment): PaymentView {
  return {
    paymentId: p.id,
    orderId: p.orderId,
    status: p.status.toLowerCase() as PaymentView["status"],
    amount: p.amount,
    qrString: p.qrString,
    qrImageUrl: p.qrImageUrl,
    expiresAt: p.expiresAt?.toISOString() ?? null,
    paidAt: p.paidAt?.toISOString() ?? null,
  };
}

/** Midtrans times are "YYYY-MM-DD HH:mm:ss" in WIB. */
function parseMidtransTime(value: string | undefined): Date | null {
  if (!value) return null;
  const d = new Date(`${value.replace(" ", "T")}+07:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function json(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value ?? null)) as Prisma.InputJsonValue;
}

export type PaymentMidtransPort = {
  credentialsFor: typeof credentialsFor;
  chargeQris: typeof chargeQris;
  getStatus: typeof getStatus;
  newOrderId: typeof newOrderId;
};

const defaultPort: PaymentMidtransPort = {
  credentialsFor,
  chargeQris,
  getStatus,
  newOrderId,
};

async function applyChargeResult(
  paymentId: string,
  charge: MidtransTransaction,
): Promise<Payment> {
  const db = getPrisma();
  await db.paymentEvent.create({
    data: {
      paymentId,
      source: "charge",
      midtransStatus: charge.transaction_status ?? null,
      raw: json(charge),
    },
  });
  return db.payment.update({
    where: { id: paymentId },
    data: {
      status: "PENDING",
      midtransTransactionId: charge.transaction_id ?? null,
      acquirer: charge.acquirer ?? null,
      qrString: charge.qr_string ?? null,
      qrImageUrl: charge.actions?.find((a) => a.name === "generate-qr-code")?.url ?? null,
      expiresAt:
        parseMidtransTime(charge.expiry_time) ?? new Date(Date.now() + PAYMENT_EXPIRY_MINUTES * 60_000),
      lastCheckedAt: new Date(),
    },
  });
}

async function recordChargeFailure(
  paymentId: string,
  err: unknown,
  kind: "timeout" | "rejected",
): Promise<void> {
  const db = getPrisma();
  if (kind === "timeout") {
    // Keep PENDING without QR so a retry can probe Midtrans before charging again.
    await db.payment.update({
      where: { id: paymentId },
      data: { lastCheckedAt: new Date() },
    });
    await db.paymentEvent.create({
      data: {
        paymentId,
        source: "charge_timeout",
        midtransStatus: err instanceof MidtransError ? err.statusCode : null,
        raw: json(err instanceof MidtransError ? err.body : { error: String(err) }),
      },
    });
    return;
  }
  await db.payment.update({
    where: { id: paymentId },
    data: { status: "FAILED", lastCheckedAt: new Date() },
  });
  await db.paymentEvent.create({
    data: {
      paymentId,
      source: "charge",
      midtransStatus: err instanceof MidtransError ? err.statusCode : null,
      raw: json(err instanceof MidtransError ? err.body : { error: String(err) }),
    },
  });
}

async function chargePayment(
  payment: Payment,
  device: Photobox & { organization: Organization },
  input: CreatePaymentRequest,
  creds: MidtransCredentials,
  port: PaymentMidtransPort,
): Promise<Payment> {
  try {
    const charge = await port.chargeQris(creds, {
      orderId: payment.orderId,
      amount: input.amount,
      expiryMinutes: PAYMENT_EXPIRY_MINUTES,
      itemName: input.description ?? "Photobooth session",
    });
    return applyChargeResult(payment.id, charge);
  } catch (err) {
    await recordChargeFailure(payment.id, err, classifyChargeFailure(err));
    throw err;
  }
}

/**
 * When the same reference already exists in a retryable state, verify Midtrans for the previous
 * orderId before issuing a new charge. Concurrent claimers lose the conditional update and return
 * the winner's row.
 */
async function resumeOrRetry(
  existing: Payment,
  device: Photobox & { organization: Organization },
  input: CreatePaymentRequest,
  port: PaymentMidtransPort,
): Promise<Payment> {
  const db = getPrisma();
  const creds = port.credentialsFor(device.organization);

  try {
    const tx = await port.getStatus(creds, existing.orderId);
    if (providerBlocksNewCharge(tx)) {
      return applyStatus(existing, tx, "status_before_retry");
    }
  } catch (err) {
    if (!isProviderNotFound(err)) {
      // Unreachable Midtrans: do not invent a second charge for an order that may already exist.
      throw err;
    }
  }

  const nextOrderId = port.newOrderId();
  const claimed = await db.payment.updateMany({
    where: {
      id: existing.id,
      status: { in: ["FAILED", "PENDING"] },
      qrString: null,
    },
    data: {
      orderId: nextOrderId,
      status: "PENDING",
      midtransTransactionId: null,
      acquirer: null,
      issuer: null,
      qrString: null,
      qrImageUrl: null,
      expiresAt: null,
      paidAt: null,
      lastCheckedAt: new Date(),
      amount: input.amount,
      sessionId: input.sessionId ?? null,
      frameName: input.frameName ?? null,
      description: input.description ?? null,
    },
  });

  if (claimed.count !== 1) {
    return db.payment.findUniqueOrThrow({ where: { id: existing.id } });
  }

  await db.paymentEvent.create({
    data: {
      paymentId: existing.id,
      source: "charge_retry",
      midtransStatus: null,
      raw: json({ previousOrderId: existing.orderId, newOrderId: nextOrderId }),
    },
  });

  const claimedPayment = await db.payment.findUniqueOrThrow({ where: { id: existing.id } });
  return chargePayment(claimedPayment, device, input, creds, port);
}

async function resolveExisting(
  existing: Payment,
  device: Photobox & { organization: Organization },
  input: CreatePaymentRequest,
  port: PaymentMidtransPort,
): Promise<Payment> {
  if (shouldReturnExistingPayment(existing)) return existing;
  if (isChargeRetryable(existing)) return resumeOrRetry(existing, device, input, port);
  return existing;
}

/** Create a QRIS payment for a booth. Same `reference` from the same booth is idempotent and retry-safe. */
export async function createPayment(
  device: Photobox & { organization: Organization },
  input: CreatePaymentRequest,
  port: PaymentMidtransPort = defaultPort,
): Promise<Payment> {
  const db = getPrisma();
  const existing = await db.payment.findUnique({
    where: { photoboxId_clientReference: { photoboxId: device.id, clientReference: input.reference } },
  });
  if (existing) return resolveExisting(existing, device, input, port);

  const creds = port.credentialsFor(device.organization);
  const orderId = port.newOrderId();
  let payment: Payment;
  try {
    payment = await db.payment.create({
      data: {
        organizationId: device.organizationId,
        photoboxId: device.id,
        orderId,
        clientReference: input.reference,
        sessionId: input.sessionId ?? null,
        frameName: input.frameName ?? null,
        description: input.description ?? null,
        amount: input.amount,
        mode: device.organization.paymentMode,
        environment: creds.environment,
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const winner = await db.payment.findUniqueOrThrow({
        where: { photoboxId_clientReference: { photoboxId: device.id, clientReference: input.reference } },
      });
      return resolveExisting(winner, device, input, port);
    }
    throw err;
  }

  return chargePayment(payment, device, input, creds, port);
}

/** Apply a transaction status that came from Midtrans's own API (never from an unverified body). */
export async function applyStatus(payment: Payment, tx: MidtransTransaction, source: string): Promise<Payment> {
  const db = getPrisma();
  await db.paymentEvent.create({
    data: { paymentId: payment.id, source, midtransStatus: tx.transaction_status ?? null, raw: json(tx) },
  });

  if (tx.gross_amount && Math.round(Number(tx.gross_amount)) !== payment.amount) {
    console.error(`[payments] amount mismatch for ${payment.orderId}: ${tx.gross_amount} vs ${payment.amount}`);
    return db.payment.update({ where: { id: payment.id }, data: { lastCheckedAt: new Date() } });
  }

  const status = nextStatus(payment.status as PaymentStatusName, mapMidtransStatus(tx.transaction_status, tx.fraud_status));
  return db.payment.update({
    where: { id: payment.id },
    data: {
      status,
      lastCheckedAt: new Date(),
      ...(tx.issuer ? { issuer: tx.issuer } : {}),
      ...(tx.acquirer ? { acquirer: tx.acquirer } : {}),
      ...(tx.transaction_id ? { midtransTransactionId: tx.transaction_id } : {}),
      ...(status === "PAID" && !payment.paidAt
        ? { paidAt: parseMidtransTime(tx.settlement_time) ?? parseMidtransTime(tx.transaction_time) ?? new Date() }
        : {}),
    },
  });
}

/** Ask Midtrans for the current status and record it. */
export async function refreshFromMidtrans(
  payment: Payment & { organization: Organization },
  source: "status" | "notification",
): Promise<Payment> {
  const tx = await getStatus(credentialsFor(payment.organization), payment.orderId);
  return applyStatus(payment, tx, source);
}

const POLL_AFTER_MS = 5_000;

/** For the booth's polling: check Midtrans directly when the webhook has not settled it yet. */
export async function currentStatus(payment: Payment & { organization: Organization }): Promise<Payment> {
  if (payment.status !== "PENDING") return payment;
  if (payment.lastCheckedAt && Date.now() - payment.lastCheckedAt.getTime() < POLL_AFTER_MS) return payment;
  try {
    return await refreshFromMidtrans(payment, "status");
  } catch (err) {
    console.error(`[payments] status check failed for ${payment.orderId}`, err);
    return payment;
  }
}

export async function cancelPayment(payment: Payment & { organization: Organization }): Promise<Payment> {
  if (payment.status !== "PENDING") return payment;
  const creds = credentialsFor(payment.organization);
  try {
    const tx = await cancelTransaction(creds, payment.orderId);
    return await applyStatus(payment, tx, "cancel");
  } catch (err) {
    if (err instanceof MidtransError) return refreshFromMidtrans(payment, "status");
    throw err;
  }
}
