-- CreateEnum
CREATE TYPE "LicenseRequestStatus" AS ENUM ('PENDING', 'FULFILLED', 'DECLINED');

-- CreateTable
CREATE TABLE "LicenseRequest" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "requestedById" UUID,
    "requestedBy" TEXT NOT NULL,
    "photoboxName" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "note" TEXT,
    "status" "LicenseRequestStatus" NOT NULL DEFAULT 'PENDING',
    "licenseId" UUID,
    "decisionNote" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LicenseRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LicenseRequest_status_createdAt_idx" ON "LicenseRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "LicenseRequest_organizationId_idx" ON "LicenseRequest"("organizationId");

-- AddForeignKey
ALTER TABLE "LicenseRequest" ADD CONSTRAINT "LicenseRequest_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LicenseRequest" ADD CONSTRAINT "LicenseRequest_licenseId_fkey" FOREIGN KEY ("licenseId") REFERENCES "License"("id") ON DELETE SET NULL ON UPDATE CASCADE;
