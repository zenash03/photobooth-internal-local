-- Persist failed Midtrans charge attempts (HTTP status, sanitized error, retryability).

ALTER TABLE "PaymentOrderAttempt" ADD COLUMN "environment" "MidtransEnvironment";
ALTER TABLE "PaymentOrderAttempt" ADD COLUMN "outcome" TEXT;
ALTER TABLE "PaymentOrderAttempt" ADD COLUMN "httpStatus" INTEGER;
ALTER TABLE "PaymentOrderAttempt" ADD COLUMN "errorMessage" TEXT;
ALTER TABLE "PaymentOrderAttempt" ADD COLUMN "retryable" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "PaymentOrderAttempt" ADD COLUMN "correlationId" TEXT;
ALTER TABLE "PaymentOrderAttempt" ADD COLUMN "providerResponse" JSONB;
