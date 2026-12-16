-- AlterTable
ALTER TABLE "License" ADD COLUMN "expiryNoticeStatus" TEXT,
ADD COLUMN "expiryNoticeExpiresAt" TIMESTAMP(3),
ADD COLUMN "expiryNoticeSentAt" TIMESTAMP(3),
ADD COLUMN "expiryNoticeAttemptedAt" TIMESTAMP(3),
ADD COLUMN "expiryNoticeError" TEXT;

-- CreateIndex
CREATE INDEX "License_type_expiresAt_idx" ON "License"("type", "expiresAt");
