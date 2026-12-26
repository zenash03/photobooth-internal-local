-- Per-photobox Cloud vouchers, redemption history, and inventory sync events.

CREATE TYPE "VoucherStatus" AS ENUM ('UNUSED', 'REDEEMED', 'EXPIRED', 'DISABLED');
CREATE TYPE "VoucherRedemptionStatus" AS ENUM ('PENDING_SYNC', 'CONFIRMED', 'CONFLICT', 'REJECTED');
CREATE TYPE "VoucherRedemptionSource" AS ENUM ('ONLINE', 'OFFLINE');
CREATE TYPE "VoucherInventoryEventKind" AS ENUM ('UPSERT', 'REMOVE');

CREATE TABLE "Voucher" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "photoboxId" UUID NOT NULL,
    "codeHash" TEXT NOT NULL,
    "codeHint" TEXT NOT NULL,
    "codeEnc" TEXT NOT NULL,
    "status" "VoucherStatus" NOT NULL DEFAULT 'UNUSED',
    "batchId" TEXT,
    "metadata" JSONB,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "redeemedAt" TIMESTAMP(3),
    "disabledAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Voucher_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "VoucherRedemption" (
    "id" UUID NOT NULL,
    "voucherId" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "photoboxId" UUID NOT NULL,
    "deviceId" UUID NOT NULL,
    "guestSessionId" UUID,
    "boothSessionId" TEXT,
    "eventId" TEXT NOT NULL,
    "source" "VoucherRedemptionSource" NOT NULL DEFAULT 'ONLINE',
    "status" "VoucherRedemptionStatus" NOT NULL DEFAULT 'PENDING_SYNC',
    "redeemedAt" TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmedAt" TIMESTAMP(3),
    "conflictReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VoucherRedemption_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "VoucherInventoryEvent" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "photoboxId" UUID NOT NULL,
    "voucherId" UUID NOT NULL,
    "kind" "VoucherInventoryEventKind" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VoucherInventoryEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Voucher_codeHash_key" ON "Voucher"("codeHash");
CREATE INDEX "Voucher_organizationId_photoboxId_status_idx" ON "Voucher"("organizationId", "photoboxId", "status");
CREATE INDEX "Voucher_photoboxId_updatedAt_idx" ON "Voucher"("photoboxId", "updatedAt");
CREATE INDEX "Voucher_organizationId_createdAt_idx" ON "Voucher"("organizationId", "createdAt");
CREATE INDEX "Voucher_status_expiresAt_idx" ON "Voucher"("status", "expiresAt");
CREATE INDEX "Voucher_batchId_idx" ON "Voucher"("batchId");

CREATE UNIQUE INDEX "VoucherRedemption_photoboxId_eventId_key" ON "VoucherRedemption"("photoboxId", "eventId");
CREATE UNIQUE INDEX "VoucherRedemption_eventId_key" ON "VoucherRedemption"("eventId");
CREATE INDEX "VoucherRedemption_voucherId_createdAt_idx" ON "VoucherRedemption"("voucherId", "createdAt");
CREATE INDEX "VoucherRedemption_organizationId_createdAt_idx" ON "VoucherRedemption"("organizationId", "createdAt");
CREATE INDEX "VoucherRedemption_photoboxId_status_idx" ON "VoucherRedemption"("photoboxId", "status");
CREATE INDEX "VoucherRedemption_status_receivedAt_idx" ON "VoucherRedemption"("status", "receivedAt");

CREATE INDEX "VoucherInventoryEvent_photoboxId_createdAt_id_idx" ON "VoucherInventoryEvent"("photoboxId", "createdAt", "id");
CREATE INDEX "VoucherInventoryEvent_voucherId_createdAt_idx" ON "VoucherInventoryEvent"("voucherId", "createdAt");

ALTER TABLE "Voucher" ADD CONSTRAINT "Voucher_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Voucher" ADD CONSTRAINT "Voucher_photoboxId_fkey" FOREIGN KEY ("photoboxId") REFERENCES "Photobox"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "VoucherRedemption" ADD CONSTRAINT "VoucherRedemption_voucherId_fkey" FOREIGN KEY ("voucherId") REFERENCES "Voucher"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VoucherRedemption" ADD CONSTRAINT "VoucherRedemption_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VoucherRedemption" ADD CONSTRAINT "VoucherRedemption_photoboxId_fkey" FOREIGN KEY ("photoboxId") REFERENCES "Photobox"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VoucherRedemption" ADD CONSTRAINT "VoucherRedemption_guestSessionId_fkey" FOREIGN KEY ("guestSessionId") REFERENCES "GuestSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "VoucherInventoryEvent" ADD CONSTRAINT "VoucherInventoryEvent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VoucherInventoryEvent" ADD CONSTRAINT "VoucherInventoryEvent_photoboxId_fkey" FOREIGN KEY ("photoboxId") REFERENCES "Photobox"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VoucherInventoryEvent" ADD CONSTRAINT "VoucherInventoryEvent_voucherId_fkey" FOREIGN KEY ("voucherId") REFERENCES "Voucher"("id") ON DELETE CASCADE ON UPDATE CASCADE;
