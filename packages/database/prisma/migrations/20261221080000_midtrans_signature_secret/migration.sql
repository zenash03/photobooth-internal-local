-- Store Midtrans HTTP notification Signature Secret Key separately from the Server Key.

ALTER TABLE "Organization" ADD COLUMN "midtransSignatureSecretEnc" TEXT;
ALTER TABLE "Organization" ADD COLUMN "midtransSignatureSecretHint" TEXT;
ALTER TABLE "Payment" ADD COLUMN "midtransSignatureSecretEnc" TEXT;
