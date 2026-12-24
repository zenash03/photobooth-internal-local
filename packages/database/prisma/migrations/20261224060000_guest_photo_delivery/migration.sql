-- Guest session / photo metadata / delivery grants for private digital delivery.
-- Image bytes stay in object storage; PostgreSQL holds metadata only.

CREATE TYPE "GuestSessionStatus" AS ENUM ('OPEN', 'COMPLETED', 'EXPIRED', 'CANCELLED');
CREATE TYPE "GuestDeliveryStatus" AS ENUM ('PENDING', 'READY', 'SENT', 'FAILED', 'EXPIRED');
CREATE TYPE "SessionPhotoKind" AS ENUM ('ORIGINAL', 'FRAMED');

CREATE TABLE "GuestSession" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "photoboxId" UUID NOT NULL,
    "boothSessionId" TEXT NOT NULL,
    "paymentId" UUID,
    "customerEmail" TEXT,
    "status" "GuestSessionStatus" NOT NULL DEFAULT 'OPEN',
    "deliveryStatus" "GuestDeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "completedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GuestSession_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SessionPhoto" (
    "id" UUID NOT NULL,
    "guestSessionId" UUID NOT NULL,
    "kind" "SessionPhotoKind" NOT NULL,
    "objectKey" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SessionPhoto_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DeliveryGrant" (
    "id" UUID NOT NULL,
    "guestSessionId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "accessCount" INTEGER NOT NULL DEFAULT 0,
    "lastAccessedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeliveryGrant_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "GuestSession_paymentId_key" ON "GuestSession"("paymentId");
CREATE UNIQUE INDEX "GuestSession_photoboxId_boothSessionId_key" ON "GuestSession"("photoboxId", "boothSessionId");
CREATE INDEX "GuestSession_organizationId_createdAt_idx" ON "GuestSession"("organizationId", "createdAt");
CREATE INDEX "GuestSession_photoboxId_createdAt_idx" ON "GuestSession"("photoboxId", "createdAt");
CREATE INDEX "GuestSession_expiresAt_idx" ON "GuestSession"("expiresAt");
CREATE INDEX "GuestSession_status_deliveryStatus_idx" ON "GuestSession"("status", "deliveryStatus");

CREATE UNIQUE INDEX "SessionPhoto_objectKey_key" ON "SessionPhoto"("objectKey");
CREATE UNIQUE INDEX "SessionPhoto_guestSessionId_kind_sequence_key" ON "SessionPhoto"("guestSessionId", "kind", "sequence");
CREATE INDEX "SessionPhoto_guestSessionId_createdAt_idx" ON "SessionPhoto"("guestSessionId", "createdAt");

CREATE UNIQUE INDEX "DeliveryGrant_tokenHash_key" ON "DeliveryGrant"("tokenHash");
CREATE INDEX "DeliveryGrant_guestSessionId_createdAt_idx" ON "DeliveryGrant"("guestSessionId", "createdAt");
CREATE INDEX "DeliveryGrant_expiresAt_idx" ON "DeliveryGrant"("expiresAt");

ALTER TABLE "GuestSession" ADD CONSTRAINT "GuestSession_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GuestSession" ADD CONSTRAINT "GuestSession_photoboxId_fkey" FOREIGN KEY ("photoboxId") REFERENCES "Photobox"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GuestSession" ADD CONSTRAINT "GuestSession_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "SessionPhoto" ADD CONSTRAINT "SessionPhoto_guestSessionId_fkey" FOREIGN KEY ("guestSessionId") REFERENCES "GuestSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DeliveryGrant" ADD CONSTRAINT "DeliveryGrant_guestSessionId_fkey" FOREIGN KEY ("guestSessionId") REFERENCES "GuestSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
