-- Pending/completed upload authorizations for device guest photo puts.
-- Object keys are server-generated; verification binds size + SHA-256 before SessionPhoto rows exist.

CREATE TYPE "GuestUploadStatus" AS ENUM ('AUTHORIZED', 'COMPLETED', 'FAILED', 'EXPIRED');

CREATE TABLE "GuestUploadAuthorization" (
    "id" UUID NOT NULL,
    "guestSessionId" UUID NOT NULL,
    "photoboxId" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "kind" "SessionPhotoKind" NOT NULL,
    "sequence" INTEGER NOT NULL,
    "objectKey" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "expectedByteSize" INTEGER NOT NULL,
    "expectedSha256" TEXT NOT NULL,
    "status" "GuestUploadStatus" NOT NULL DEFAULT 'AUTHORIZED',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "sessionPhotoId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GuestUploadAuthorization_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "GuestUploadAuthorization_objectKey_key" ON "GuestUploadAuthorization"("objectKey");
CREATE UNIQUE INDEX "GuestUploadAuthorization_sessionPhotoId_key" ON "GuestUploadAuthorization"("sessionPhotoId");
CREATE INDEX "GuestUploadAuthorization_guestSessionId_kind_sequence_idx" ON "GuestUploadAuthorization"("guestSessionId", "kind", "sequence");
CREATE INDEX "GuestUploadAuthorization_photoboxId_createdAt_idx" ON "GuestUploadAuthorization"("photoboxId", "createdAt");
CREATE INDEX "GuestUploadAuthorization_status_expiresAt_idx" ON "GuestUploadAuthorization"("status", "expiresAt");
CREATE INDEX "GuestUploadAuthorization_expiresAt_idx" ON "GuestUploadAuthorization"("expiresAt");

ALTER TABLE "GuestUploadAuthorization" ADD CONSTRAINT "GuestUploadAuthorization_guestSessionId_fkey" FOREIGN KEY ("guestSessionId") REFERENCES "GuestSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GuestUploadAuthorization" ADD CONSTRAINT "GuestUploadAuthorization_sessionPhotoId_fkey" FOREIGN KEY ("sessionPhotoId") REFERENCES "SessionPhoto"("id") ON DELETE SET NULL ON UPDATE CASCADE;
