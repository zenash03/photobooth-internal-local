-- Soft lease + redacted error for retry-safe guest photo retention cleanup.

ALTER TABLE "GuestSession" ADD COLUMN "cleanupLeaseUntil" TIMESTAMP(3);
ALTER TABLE "GuestSession" ADD COLUMN "cleanupLastError" TEXT;
ALTER TABLE "GuestSession" ADD COLUMN "cleanupAttemptedAt" TIMESTAMP(3);

CREATE INDEX "GuestSession_expiresAt_cleanupLeaseUntil_idx" ON "GuestSession"("expiresAt", "cleanupLeaseUntil");
