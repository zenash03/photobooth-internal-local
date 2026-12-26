import { MAX_PAYMENT_IDR, MIN_PAYMENT_IDR, type DevicePricingView } from "@memori-abadi/contracts";
import { getPrisma, type PhotoboxPricing } from "@memori-abadi/database";
import { PricingAdminError, PricingError } from "./errors";

export const MAX_PRINT_QUANTITY = 50;

export type PricingSnapshot = {
  capturePrice: number;
  printPrice: number;
  printQuantity: number;
  totalAmount: number;
  currency: "IDR";
  version: number;
};

export function calculateTotal(capturePrice: number, printPrice: number, printQuantity: number): number {
  return capturePrice + printPrice * printQuantity;
}

export function parseNonNegativeInt(value: unknown, label: string): number {
  if (typeof value === "string" && value.trim() === "") {
    throw new PricingAdminError(`Enter the ${label}.`);
  }
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(n)) throw new PricingAdminError(`${label} must be a whole rupiah amount.`);
  if (n < 0) throw new PricingAdminError(`${label} cannot be negative.`);
  if (n > MAX_PAYMENT_IDR) throw new PricingAdminError(`${label} is too large.`);
  return n;
}

export function parsePrintQuantity(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(n)) throw new PricingError(400, "BAD_REQUEST", "printQuantity must be a whole number.");
  if (n < 0 || n > MAX_PRINT_QUANTITY) {
    throw new PricingError(400, "BAD_REQUEST", `printQuantity must be between 0 and ${MAX_PRINT_QUANTITY}.`);
  }
  return n;
}

function toDeviceView(row: PhotoboxPricing): DevicePricingView {
  return {
    capturePrice: row.capturePrice,
    printPrice: row.printPrice,
    currency: row.currency,
    version: row.version,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getPhotoboxPricing(organizationId: string, photoboxId: string) {
  return getPrisma().photoboxPricing.findFirst({
    where: { photoboxId, organizationId },
  });
}

export async function upsertPhotoboxPricing(input: {
  organizationId: string;
  photoboxId: string;
  capturePrice: number;
  printPrice: number;
}): Promise<PhotoboxPricing> {
  const capturePrice = parseNonNegativeInt(input.capturePrice, "capture fee");
  const printPrice = parseNonNegativeInt(input.printPrice, "print fee");
  const db = getPrisma();
  const box = await db.photobox.findFirst({
    where: { id: input.photoboxId, organizationId: input.organizationId },
    select: { id: true },
  });
  if (!box) throw new PricingAdminError("Photobox not found.");

  const existing = await db.photoboxPricing.findUnique({ where: { photoboxId: input.photoboxId } });
  if (!existing) {
    return db.photoboxPricing.create({
      data: {
        organizationId: input.organizationId,
        photoboxId: input.photoboxId,
        capturePrice,
        printPrice,
        currency: "IDR",
      },
    });
  }
  if (existing.organizationId !== input.organizationId) throw new PricingAdminError("Photobox not found.");
  return db.photoboxPricing.update({
    where: { id: existing.id },
    data: { capturePrice, printPrice, version: { increment: 1 } },
  });
}

export async function getDevicePricing(device: { id: string; organizationId: string }): Promise<DevicePricingView> {
  const row = await getPhotoboxPricing(device.organizationId, device.id);
  if (!row) throw new PricingError(404, "PRICING_NOT_CONFIGURED", "Pricing is not configured for this photobox.");
  return toDeviceView(row);
}

/**
 * When a photobox has Cloud pricing, Cloud computes the charge from printQuantity.
 * A booth-supplied amount is accepted only when it matches that total.
 * Photoboxes without pricing keep the existing booth-supplied amount behavior.
 */
export async function resolvePaymentPricing(
  device: { id: string; organizationId: string },
  input: { amount: number; printQuantity?: number | undefined },
): Promise<{ amount: number; snapshot: PricingSnapshot | null }> {
  const pricing = await getPhotoboxPricing(device.organizationId, device.id);
  if (!pricing) {
    if (input.printQuantity !== undefined) {
      throw new PricingError(409, "PRICING_NOT_CONFIGURED", "Pricing is not configured for this photobox.");
    }
    return { amount: input.amount, snapshot: null };
  }
  if (input.printQuantity === undefined) {
    throw new PricingError(400, "BAD_REQUEST", "printQuantity is required when photobox pricing is configured.");
  }
  const printQuantity = parsePrintQuantity(input.printQuantity);
  const totalAmount = calculateTotal(pricing.capturePrice, pricing.printPrice, printQuantity);
  if (totalAmount < MIN_PAYMENT_IDR || totalAmount > MAX_PAYMENT_IDR) {
    throw new PricingError(
      400,
      "BAD_REQUEST",
      `Calculated total must be between ${MIN_PAYMENT_IDR} and ${MAX_PAYMENT_IDR} rupiah.`,
    );
  }
  if (input.amount !== totalAmount) {
    throw new PricingError(400, "BAD_REQUEST", "Payment amount does not match Cloud pricing.");
  }
  return {
    amount: totalAmount,
    snapshot: {
      capturePrice: pricing.capturePrice,
      printPrice: pricing.printPrice,
      printQuantity,
      totalAmount,
      currency: pricing.currency,
      version: pricing.version,
    },
  };
}

export function pricingErrorResponse(err: unknown): { status: number; code: PricingError["code"]; message: string } | null {
  if (err instanceof PricingError) return { status: err.status, code: err.code, message: err.message };
  return null;
}
