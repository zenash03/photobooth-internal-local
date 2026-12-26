import { PAYMENT_EXPIRY_MINUTES, type CreatePaymentRequest, type PaymentView } from "@memori-abadi/contracts";
import { getPrisma, Prisma, type Photobox, type Organization, type Payment } from "@memori-abadi/database";
import {
  cancelTransaction,
  chargeQris,
  credentialsFor,
  credentialsForPayment,
  describeMidtransFailure,
  describeResolvedCredentials,
  getStatus,
  MidtransError,
  newOrderId,
  PaymentQrUnavailableError,
  qrisQrData,
  qrisQrImageUrl,
  sanitizeMidtransBody,
  type MidtransCredentials,
  type MidtransTransaction,
} from "./midtrans";
import {
  chargeFailureRetryable,
  chargeLockUntil,
  claimRetryWhere,
  classifyChargeFailure,
  isChargeInFlight,
  isChargeRetryable,
  isProviderNotFound,
  PaymentConflictError,
  paymentRequestFingerprint,
  providerBlocksNewCharge,
  shouldReturnExistingPayment,
  type ChargeFailureKind,
} from "./payment-retry";
import { mapMidtransStatus, nextStatus, type PaymentStatusName } from "./status-rules";
import { resolvePaymentPricing } from "@/lib/server/pricing/service";

export { PaymentConflictError };

export function toView(p: Payment): PaymentView {
  return {
    paymentId: p.id,
    clientReference: p.clientReference,
    orderId: p.orderId,
    status: p.status.toLowerCase() as PaymentView["status"],
    amount: p.amount,
    qrCodeUrl: p.qrImageUrl,
    qrCodeData: p.qrString,
    qrString: p.qrString,
    qrImageUrl: p.qrImageUrl,
    expiresAt: p.expiresAt?.toISOString() ?? null,
    paidAt: p.paidAt?.toISOString() ?? null,
    pricing:
      p.capturePrice != null && p.printPrice != null && p.printQuantity != null && p.pricingCurrency
        ? {
            capturePrice: p.capturePrice,
            printPrice: p.printPrice,
            printQuantity: p.printQuantity,
            totalAmount: p.amount,
            currency: p.pricingCurrency,
            version: p.pricingVersion,
          }
        : null,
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
  credentialsForPayment: typeof credentialsForPayment;
  chargeQris: typeof chargeQris;
  getStatus: typeof getStatus;
  cancelTransaction: typeof cancelTransaction;
  newOrderId: typeof newOrderId;
};

const defaultPort: PaymentMidtransPort = {
  credentialsFor,
  credentialsForPayment,
  chargeQris,
  getStatus,
  cancelTransaction,
  newOrderId,
};

/** Persist-side failures must never hide the original Midtrans error or trigger another charge. */
export async function swallowPersistError(work: () => Promise<void>): Promise<void> {
  try {
    await work();
  } catch (err) {
    console.error("[payments] failed to persist charge attempt", err instanceof Error ? err.message : "unknown");
  }
}

async function recordOrderAttempt(
  paymentId: string,
  orderId: string,
  environment: Payment["environment"],
): Promise<void> {
  const db = getPrisma();
  try {
    await db.paymentOrderAttempt.create({
      data: { paymentId, orderId, environment, outcome: "pending", retryable: true },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return;
    throw err;
  }
}

async function applyChargeResult(paymentId: string, orderId: string, charge: MidtransTransaction): Promise<Payment> {
  const db = getPrisma();
  await db.paymentEvent.create({
    data: {
      paymentId,
      source: "charge",
      midtransStatus: charge.transaction_status ?? null,
      raw: json(charge),
    },
  });
  // Never overwrite a payment that already moved past charge (e.g. concurrent webhook PAID).
  await db.payment.updateMany({
    where: { id: paymentId, status: { in: ["PENDING", "FAILED"] } },
    data: {
      status: "PENDING",
      midtransTransactionId: charge.transaction_id ?? null,
      acquirer: charge.acquirer ?? null,
      qrString: qrisQrData(charge),
      qrImageUrl: qrisQrImageUrl(charge),
      expiresAt:
        parseMidtransTime(charge.expiry_time) ?? new Date(Date.now() + PAYMENT_EXPIRY_MINUTES * 60_000),
      lastCheckedAt: new Date(),
      chargeLockUntil: null,
    },
  });
  await db.paymentOrderAttempt.updateMany({
    where: { paymentId, orderId },
    data: { outcome: "charged", retryable: false, httpStatus: null, errorMessage: null },
  });
  return db.payment.findUniqueOrThrow({ where: { id: paymentId } });
}

function providerErrorMessage(err: unknown): string {
  if (err instanceof MidtransError) return err.message.slice(0, 500);
  if (err instanceof Error) return err.message.slice(0, 500);
  return String(err).slice(0, 500);
}

async function recordChargeFailure(payment: Payment, err: unknown, kind: ChargeFailureKind): Promise<void> {
  const db = getPrisma();
  const retryable = chargeFailureRetryable(kind);
  const details = err instanceof MidtransError ? describeMidtransFailure(err) : { message: providerErrorMessage(err) };
  const orderId = (err instanceof MidtransError && err.context?.orderId) || payment.orderId;
  const parsedStatus = err instanceof MidtransError ? Number(err.statusCode) : Number.NaN;
  const httpStatus =
    err instanceof MidtransError
      ? (err.context?.httpStatus ?? (Number.isFinite(parsedStatus) ? parsedStatus : null))
      : null;
  const source = kind === "timeout" ? "charge_timeout" : "charge_failed";

  await swallowPersistError(async () => {
    if (kind === "timeout") {
      await db.payment.updateMany({
        where: { id: payment.id, status: "PENDING" },
        data: { lastCheckedAt: new Date(), chargeLockUntil: null },
      });
    } else {
      await db.payment.updateMany({
        where: { id: payment.id, status: { in: ["PENDING", "FAILED"] } },
        data: { status: "FAILED", lastCheckedAt: new Date(), chargeLockUntil: null },
      });
    }
    await db.paymentOrderAttempt.updateMany({
      where: { paymentId: payment.id, orderId },
      data: {
        outcome: kind === "timeout" ? "timeout" : "failed",
        httpStatus: Number.isFinite(httpStatus) ? httpStatus : null,
        errorMessage: providerErrorMessage(err),
        retryable,
        correlationId: err instanceof MidtransError ? err.context?.correlationId ?? null : null,
        environment: payment.environment,
        providerResponse: json(sanitizeMidtransBody(details)),
      },
    });
    await db.paymentEvent.create({
      data: {
        paymentId: payment.id,
        source,
        midtransStatus: err instanceof MidtransError ? err.statusCode : null,
        raw: json(sanitizeMidtransBody(details)),
      },
    });
  });
}

/**
 * Enter Midtrans charge at most once per lock generation. Extends chargeLockUntil via CAS so a
 * second worker holding a stale lock timestamp cannot start another chargeQris call.
 */
async function chargePayment(
  payment: Payment,
  input: CreatePaymentRequest,
  creds: MidtransCredentials,
  port: PaymentMidtransPort,
): Promise<Payment> {
  const db = getPrisma();
  const expectedLock = payment.chargeLockUntil;
  if (!expectedLock) {
    return db.payment.findUniqueOrThrow({ where: { id: payment.id } });
  }
  const now = new Date();
  const claimed = await db.payment.updateMany({
    where: {
      id: payment.id,
      status: { in: ["PENDING", "FAILED"] },
      qrString: null,
      qrImageUrl: null,
      chargeLockUntil: expectedLock,
    },
    data: { chargeLockUntil: chargeLockUntil(now), lastCheckedAt: now },
  });
  if (claimed.count !== 1) {
    // Another worker already entered charge (or the row moved on). Return current state.
    const current = await db.payment.findUniqueOrThrow({ where: { id: payment.id } });
    if (shouldReturnExistingPayment(current) || isChargeInFlight(current, now)) return current;
    return current;
  }

  try {
    const charge = await port.chargeQris(creds, {
      orderId: payment.orderId,
      amount: input.amount,
      expiryMinutes: PAYMENT_EXPIRY_MINUTES,
      itemName: input.description ?? "Photobooth session",
    });
    const stored = await applyChargeResult(payment.id, payment.orderId, charge);
    if (stored.status === "PENDING" && !qrisQrImageUrl(charge)) {
      const err = new PaymentQrUnavailableError();
      await recordChargeFailure(payment, err, "rejected");
      throw err;
    }
    return stored;
  } catch (err) {
    if (err instanceof PaymentQrUnavailableError) throw err;
    if (err instanceof MidtransError) {
      const org = await db.organization.findUnique({
        where: { id: payment.organizationId },
        select: { midtransServerKeyEnc: true },
      });
      console.error("[payments] Midtrans charge failed", describeMidtransFailure(err), describeResolvedCredentials({
        mode: payment.mode,
        environment: creds.environment,
        serverKey: creds.serverKey,
        paymentEnc: payment.midtransServerKeyEnc,
        orgEnc: org?.midtransServerKeyEnc,
      }));
    }
    await recordChargeFailure(payment, err, classifyChargeFailure(err));
    throw err;
  }
}

/** Live lock: return current state. Do not probe Midtrans or start another charge. */
async function resumeInFlight(existing: Payment): Promise<Payment> {
  return getPrisma().payment.findUniqueOrThrow({ where: { id: existing.id } });
}

/**
 * When the same reference already exists in a retryable state, verify Midtrans for the previous
 * orderId before issuing a new charge. Concurrent claimers lose the conditional update and return
 * the winner's row. Prior order ids remain in PaymentOrderAttempt for late webhooks.
 */
async function resumeOrRetry(
  existing: Payment,
  input: CreatePaymentRequest,
  port: PaymentMidtransPort,
): Promise<Payment> {
  const db = getPrisma();
  const creds = port.credentialsForPayment(existing);
  const previousOrderId = existing.orderId;

  try {
    const tx = await port.getStatus(creds, previousOrderId);
    if (providerBlocksNewCharge(tx)) {
      return applyStatus(existing, tx, "status_before_retry");
    }
  } catch (err) {
    if (!isProviderNotFound(err)) {
      throw err;
    }
  }

  const nextOrderId = port.newOrderId();
  const now = new Date();
  const claimed = await db.payment.updateMany({
    where: claimRetryWhere(existing.id, now),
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
      lastCheckedAt: now,
      chargeLockUntil: chargeLockUntil(now),
      // Immutable create fields stay as originally fingerprinted; amount already matched.
      sessionId: existing.sessionId,
      frameName: existing.frameName,
      description: existing.description,
    },
  });

  if (claimed.count !== 1) {
    const current = await db.payment.findUniqueOrThrow({ where: { id: existing.id } });
    if (isChargeInFlight(current)) return resumeInFlight(current);
    if (shouldReturnExistingPayment(current)) return current;
    return current;
  }

  await recordOrderAttempt(existing.id, nextOrderId, existing.environment);
  await db.paymentEvent.create({
    data: {
      paymentId: existing.id,
      source: "charge_retry",
      midtransStatus: null,
      raw: json({ previousOrderId, newOrderId: nextOrderId }),
    },
  });

  const claimedPayment = await db.payment.findUniqueOrThrow({ where: { id: existing.id } });
  return chargePayment(claimedPayment, input, creds, port);
}

function assertFingerprint(existing: Payment, fingerprint: string): void {
  if (!existing.requestFingerprint || existing.requestFingerprint === fingerprint) return;
  throw new PaymentConflictError(
    "This payment reference was already used with different amount or details. Use a new reference.",
  );
}

async function resolveExisting(
  existing: Payment,
  input: CreatePaymentRequest,
  fingerprint: string,
  port: PaymentMidtransPort,
): Promise<Payment> {
  assertFingerprint(existing, fingerprint);
  if (shouldReturnExistingPayment(existing)) return existing;
  if (isChargeInFlight(existing)) return resumeInFlight(existing);
  const lastAttempt = await getPrisma().paymentOrderAttempt.findFirst({
    where: { paymentId: existing.id },
    orderBy: { createdAt: "desc" },
    select: { retryable: true, errorMessage: true, httpStatus: true, providerResponse: true, correlationId: true, environment: true, orderId: true },
  });
  if (existing.status === "FAILED" && lastAttempt && lastAttempt.retryable === false) {
    throw new MidtransError(
      lastAttempt.errorMessage ?? "Midtrans rejected this charge",
      lastAttempt.httpStatus != null ? String(lastAttempt.httpStatus) : null,
      lastAttempt.providerResponse,
      {
        httpStatus: lastAttempt.httpStatus ?? 0,
        endpoint: "https://api.sandbox.midtrans.com/v2/charge",
        environment: lastAttempt.environment ?? existing.environment,
        orderId: lastAttempt.orderId,
        contentType: "application/json",
        correlationId: lastAttempt.correlationId ?? "replay",
        requestHeaders: { Accept: "application/json", "Content-Type": "application/json", Authorization: "Basic [redacted]" },
      },
    );
  }
  if (isChargeRetryable(existing, new Date(), lastAttempt?.retryable ?? true)) {
    return resumeOrRetry(existing, input, port);
  }
  return existing;
}

/** Create a QRIS payment for a booth. Same `reference` from the same booth is idempotent and retry-safe. */
export async function createPayment(
  device: Photobox & { organization: Organization },
  input: CreatePaymentRequest,
  port: PaymentMidtransPort = defaultPort,
): Promise<Payment> {
  const db = getPrisma();
  const resolved = await resolvePaymentPricing(device, input);
  const pricedInput = { ...input, amount: resolved.amount };
  const fingerprint = paymentRequestFingerprint(pricedInput);
  const existing = await db.payment.findUnique({
    where: { photoboxId_clientReference: { photoboxId: device.id, clientReference: input.reference } },
  });
  if (existing) return resolveExisting(existing, pricedInput, fingerprint, port);

  const creds = port.credentialsFor(device.organization);
  const orderId = port.newOrderId();
  const now = new Date();
  let payment: Payment;
  try {
    payment = await db.payment.create({
      data: {
        organizationId: device.organizationId,
        photoboxId: device.id,
        orderId,
        clientReference: input.reference,
        requestFingerprint: fingerprint,
        sessionId: input.sessionId ?? null,
        frameName: input.frameName ?? null,
        description: input.description ?? null,
        amount: resolved.amount,
        capturePrice: resolved.snapshot?.capturePrice ?? null,
        printPrice: resolved.snapshot?.printPrice ?? null,
        printQuantity: resolved.snapshot?.printQuantity ?? null,
        pricingCurrency: resolved.snapshot?.currency ?? null,
        pricingVersion: resolved.snapshot?.version ?? null,
        mode: device.organization.paymentMode,
        environment: creds.environment,
        midtransServerKeyEnc:
          device.organization.paymentMode === "OWN" ? device.organization.midtransServerKeyEnc : null,
        midtransSignatureSecretEnc:
          device.organization.paymentMode === "OWN" ? device.organization.midtransSignatureSecretEnc : null,
        midtransLegacyServerKeyHmac: false,
        chargeLockUntil: chargeLockUntil(now),
        lastCheckedAt: now,
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const winner = await db.payment.findUniqueOrThrow({
        where: { photoboxId_clientReference: { photoboxId: device.id, clientReference: input.reference } },
      });
      return resolveExisting(winner, pricedInput, fingerprint, port);
    }
    throw err;
  }

  await recordOrderAttempt(payment.id, orderId, creds.environment);
  return chargePayment(payment, pricedInput, port.credentialsForPayment(payment), port);
}

/** Apply a transaction status that came from Midtrans's own API (never from an unverified body). */
export async function applyStatus(payment: Payment, tx: MidtransTransaction, source: string): Promise<Payment> {
  const db = getPrisma();
  await db.paymentEvent.create({
    data: { paymentId: payment.id, source, midtransStatus: tx.transaction_status ?? null, raw: json(tx) },
  });

  return db.$transaction(async (txDb) => {
    const current = await txDb.payment.findUniqueOrThrow({ where: { id: payment.id } });

    if (tx.gross_amount && Math.round(Number(tx.gross_amount)) !== current.amount) {
      console.error(`[payments] amount mismatch for ${current.orderId}: ${tx.gross_amount} vs ${current.amount}`);
      return txDb.payment.update({ where: { id: current.id }, data: { lastCheckedAt: new Date() } });
    }

    const incoming = mapMidtransStatus(tx.transaction_status, tx.fraud_status);
    const desired = nextStatus(current.status as PaymentStatusName, incoming);
    const meta = {
      lastCheckedAt: new Date(),
      ...(tx.issuer ? { issuer: tx.issuer } : {}),
      ...(tx.acquirer ? { acquirer: tx.acquirer } : {}),
      ...(tx.transaction_id ? { midtransTransactionId: tx.transaction_id } : {}),
    };

    if (desired === current.status) {
      return txDb.payment.update({ where: { id: current.id }, data: meta });
    }

    const advanced = await txDb.payment.updateMany({
      where: { id: current.id, status: current.status },
      data: {
        status: desired,
        ...meta,
        ...(desired === "PAID" && !current.paidAt
          ? { paidAt: parseMidtransTime(tx.settlement_time) ?? parseMidtransTime(tx.transaction_time) ?? new Date() }
          : {}),
        chargeLockUntil: null,
      },
    });

    if (advanced.count === 0) {
      // Lost the compare-and-swap; re-read and advance only forward from the fresh row.
      const fresh = await txDb.payment.findUniqueOrThrow({ where: { id: current.id } });
      const retryDesired = nextStatus(fresh.status as PaymentStatusName, incoming);
      if (retryDesired !== fresh.status) {
        await txDb.payment.updateMany({
          where: { id: fresh.id, status: fresh.status },
          data: {
            status: retryDesired,
            ...meta,
            ...(retryDesired === "PAID" && !fresh.paidAt
              ? { paidAt: parseMidtransTime(tx.settlement_time) ?? parseMidtransTime(tx.transaction_time) ?? new Date() }
              : {}),
            chargeLockUntil: null,
          },
        });
      } else {
        await txDb.payment.update({ where: { id: fresh.id }, data: meta });
      }
    }

    return txDb.payment.findUniqueOrThrow({ where: { id: payment.id } });
  });
}

/** Payment belonging to this photobox, or null (never another booth's row). */
export async function getDevicePayment(photoboxId: string, paymentId: string) {
  return getPrisma().payment.findFirst({
    where: { id: paymentId, photoboxId },
    include: { organization: true },
  });
}

/** Resolve a payment by current or historical Midtrans order id (for webhooks). */
export async function findPaymentByOrderId(orderId: string): Promise<(Payment & { organization: Organization }) | null> {
  const db = getPrisma();
  const byCurrent = await db.payment.findUnique({ where: { orderId }, include: { organization: true } });
  if (byCurrent) return byCurrent;
  const attempt = await db.paymentOrderAttempt.findUnique({
    where: { orderId },
    include: { payment: { include: { organization: true } } },
  });
  return attempt?.payment ?? null;
}

/** Ask Midtrans for the current status and record it. Uses the payment's own credentials/environment. */
export async function refreshFromMidtrans(
  payment: Payment & { organization?: Organization },
  source: "status" | "notification",
  orderId: string = payment.orderId,
  port: PaymentMidtransPort = defaultPort,
): Promise<Payment> {
  const tx = await port.getStatus(port.credentialsForPayment(payment, payment.organization), orderId);
  return applyStatus(payment, tx, source);
}

const POLL_AFTER_MS = 5_000;

/** For the booth's polling: check Midtrans directly when the webhook has not settled it yet. */
export async function currentStatus(
  payment: Payment & { organization?: Organization },
  port: PaymentMidtransPort = defaultPort,
): Promise<Payment> {
  if (payment.status !== "PENDING") return payment;
  if (payment.lastCheckedAt && Date.now() - payment.lastCheckedAt.getTime() < POLL_AFTER_MS) return payment;
  try {
    return await refreshFromMidtrans(payment, "status", payment.orderId, port);
  } catch (err) {
    console.error("[payments] status check failed", {
      orderId: payment.orderId,
      paymentId: payment.id,
      error: err instanceof Error ? err.name : "unknown",
    });
    return payment;
  }
}

export async function cancelPayment(
  payment: Payment & { organization?: Organization },
  port: PaymentMidtransPort = defaultPort,
): Promise<Payment> {
  if (payment.status !== "PENDING") return payment;
  const creds = port.credentialsForPayment(payment);
  try {
    const tx = await port.cancelTransaction(creds, payment.orderId);
    return await applyStatus(payment, tx, "cancel");
  } catch (err) {
    if (err instanceof MidtransError) return refreshFromMidtrans(payment, "status", payment.orderId, port);
    throw err;
  }
}
