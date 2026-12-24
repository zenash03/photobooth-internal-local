-- Transactional outbox for customer gallery emails.
-- Temporarily stores AES-GCM sealed raw delivery tokens until Resend accepts the send.

CREATE TYPE "GalleryEmailDeliveryStatus" AS ENUM ('PENDING', 'PROCESSING', 'ACCEPTED', 'FAILED', 'CANCELLED');

CREATE TABLE "GalleryEmailDelivery" (
    "id" UUID NOT NULL,
    "guestSessionId" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "deliveryGrantId" UUID NOT NULL,
    "recipientEmail" TEXT NOT NULL,
    "rawTokenEnc" TEXT,
    "status" "GalleryEmailDeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 5,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastAttemptAt" TIMESTAMP(3),
    "lastError" TEXT,
    "providerMessageId" TEXT,
    "acceptedAt" TIMESTAMP(3),
    "processingUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GalleryEmailDelivery_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "GalleryEmailDelivery_guestSessionId_key" ON "GalleryEmailDelivery"("guestSessionId");
CREATE UNIQUE INDEX "GalleryEmailDelivery_deliveryGrantId_key" ON "GalleryEmailDelivery"("deliveryGrantId");
CREATE INDEX "GalleryEmailDelivery_status_nextAttemptAt_idx" ON "GalleryEmailDelivery"("status", "nextAttemptAt");
CREATE INDEX "GalleryEmailDelivery_organizationId_createdAt_idx" ON "GalleryEmailDelivery"("organizationId", "createdAt");
CREATE INDEX "GalleryEmailDelivery_processingUntil_idx" ON "GalleryEmailDelivery"("processingUntil");

ALTER TABLE "GalleryEmailDelivery" ADD CONSTRAINT "GalleryEmailDelivery_guestSessionId_fkey" FOREIGN KEY ("guestSessionId") REFERENCES "GuestSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GalleryEmailDelivery" ADD CONSTRAINT "GalleryEmailDelivery_deliveryGrantId_fkey" FOREIGN KEY ("deliveryGrantId") REFERENCES "DeliveryGrant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
