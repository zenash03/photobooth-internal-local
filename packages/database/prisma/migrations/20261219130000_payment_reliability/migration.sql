-- Phase 4.2 / 4.3: payment concurrency, historical order ids, request fingerprint, credential snapshot.

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN "requestFingerprint" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Payment" ADD COLUMN "midtransServerKeyEnc" TEXT;
ALTER TABLE "Payment" ADD COLUMN "chargeLockUntil" TIMESTAMP(3);

-- Backfill OWN-mode encrypted key snapshots from the organization at migration time.
UPDATE "Payment" AS p
SET "midtransServerKeyEnc" = o."midtransServerKeyEnc"
FROM "Organization" AS o
WHERE p."organizationId" = o."id" AND p."mode" = 'OWN';

-- CreateTable
CREATE TABLE "PaymentOrderAttempt" (
    "id" UUID NOT NULL,
    "paymentId" UUID NOT NULL,
    "orderId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentOrderAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PaymentOrderAttempt_orderId_key" ON "PaymentOrderAttempt"("orderId");

-- CreateIndex
CREATE INDEX "PaymentOrderAttempt_paymentId_createdAt_idx" ON "PaymentOrderAttempt"("paymentId", "createdAt");

-- AddForeignKey
ALTER TABLE "PaymentOrderAttempt" ADD CONSTRAINT "PaymentOrderAttempt_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Preserve every current order id as an attempt so late webhooks still resolve.
INSERT INTO "PaymentOrderAttempt" ("id", "paymentId", "orderId", "createdAt")
SELECT gen_random_uuid(), p."id", p."orderId", p."createdAt"
FROM "Payment" AS p;
