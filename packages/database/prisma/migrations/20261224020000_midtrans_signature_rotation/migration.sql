-- Dual Signature Secret rotation, plus explicit legacy HMAC for payments created before this change.

ALTER TABLE "Organization" ADD COLUMN "midtransPrevSignatureSecretEnc" TEXT;
ALTER TABLE "Organization" ADD COLUMN "midtransPrevSignatureSecretExpiresAt" TIMESTAMP(3);

ALTER TABLE "Payment" ADD COLUMN "midtransLegacyServerKeyHmac" BOOLEAN NOT NULL DEFAULT false;

-- Existing rows with no Signature Secret snapshot keep the pre-28 October 2026 Server Key HMAC.
UPDATE "Payment" SET "midtransLegacyServerKeyHmac" = true WHERE "midtransSignatureSecretEnc" IS NULL;
