-- Per-photobox capture/print pricing and payment/session snapshots.

CREATE TYPE "Currency" AS ENUM ('IDR');

CREATE TABLE "PhotoboxPricing" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "photoboxId" UUID NOT NULL,
    "capturePrice" INTEGER NOT NULL,
    "printPrice" INTEGER NOT NULL,
    "currency" "Currency" NOT NULL DEFAULT 'IDR',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PhotoboxPricing_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PhotoboxPricing_capturePrice_nonnegative" CHECK ("capturePrice" >= 0),
    CONSTRAINT "PhotoboxPricing_printPrice_nonnegative" CHECK ("printPrice" >= 0)
);

CREATE UNIQUE INDEX "PhotoboxPricing_photoboxId_key" ON "PhotoboxPricing"("photoboxId");
CREATE INDEX "PhotoboxPricing_organizationId_idx" ON "PhotoboxPricing"("organizationId");

ALTER TABLE "PhotoboxPricing" ADD CONSTRAINT "PhotoboxPricing_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PhotoboxPricing" ADD CONSTRAINT "PhotoboxPricing_photoboxId_fkey" FOREIGN KEY ("photoboxId") REFERENCES "Photobox"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Payment" ADD COLUMN "capturePrice" INTEGER;
ALTER TABLE "Payment" ADD COLUMN "printPrice" INTEGER;
ALTER TABLE "Payment" ADD COLUMN "printQuantity" INTEGER;
ALTER TABLE "Payment" ADD COLUMN "pricingCurrency" "Currency";
ALTER TABLE "Payment" ADD COLUMN "pricingVersion" INTEGER;

ALTER TABLE "GuestSession" ADD COLUMN "capturePrice" INTEGER;
ALTER TABLE "GuestSession" ADD COLUMN "printPrice" INTEGER;
ALTER TABLE "GuestSession" ADD COLUMN "printQuantity" INTEGER;
ALTER TABLE "GuestSession" ADD COLUMN "totalAmount" INTEGER;
ALTER TABLE "GuestSession" ADD COLUMN "pricingCurrency" "Currency";
