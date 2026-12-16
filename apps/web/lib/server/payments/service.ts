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
  type MidtransTransaction,
} from "./midtrans";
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

/** Create a QRIS payment for a booth. Same `reference` from the same booth returns the existing payment. */
export async function createPayment(device: Photobox & { organization: Organization }, input: CreatePaymentRequest): Promise<Payment> {
  const db = getPrisma();
  const existing = await db.payment.findUnique({
    where: { photoboxId_clientReference: { photoboxId: device.id, clientReference: input.reference } },
  });
  if (existing) return existing;

  const creds = credentialsFor(device.organization); // throws PaymentNotConfiguredError
  const orderId = newOrderId();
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
    // The same reference raced in twice: return the one that won.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return db.payment.findUniqueOrThrow({
        where: { photoboxId_clientReference: { photoboxId: device.id, clientReference: input.reference } },
      });
    }
    throw err;
  }

  let charge: MidtransTransaction;
  try {
    charge = await chargeQris(creds, {
      orderId,
      amount: input.amount,
      expiryMinutes: PAYMENT_EXPIRY_MINUTES,
      itemName: input.description ?? "Photobooth session",
    });
  } catch (err) {
    await db.payment.update({ where: { id: payment.id }, data: { status: "FAILED", lastCheckedAt: new Date() } });
    await db.paymentEvent.create({
      data: {
        paymentId: payment.id,
        source: "charge",
        midtransStatus: err instanceof MidtransError ? err.statusCode : null,
        raw: json(err instanceof MidtransError ? err.body : { error: String(err) }),
      },
    });
    throw err;
  }

  await db.paymentEvent.create({
    data: { paymentId: payment.id, source: "charge", midtransStatus: charge.transaction_status ?? null, raw: json(charge) },
  });
  return db.payment.update({
    where: { id: payment.id },
    data: {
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

/** Apply a transaction status that came from Midtrans's own API (never from an unverified body). */
async function applyStatus(payment: Payment, tx: MidtransTransaction, source: string): Promise<Payment> {
  const db = getPrisma();
  await db.paymentEvent.create({
    data: { paymentId: payment.id, source, midtransStatus: tx.transaction_status ?? null, raw: json(tx) },
  });

  // Guard against a mismatched order: amount must match what we charged.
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
    // Already paid/expired on Midtrans' side: take its status instead.
    if (err instanceof MidtransError) return refreshFromMidtrans(payment, "status");
    throw err;
  }
}
