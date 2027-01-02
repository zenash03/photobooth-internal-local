-- People asking for an account on the public home page.
CREATE TYPE "PartnerLeadStatus" AS ENUM ('NEW', 'CONTACTED', 'APPROVED', 'DECLINED');

CREATE TABLE "PartnerLead" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "businessName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "booths" TEXT NOT NULL,
    "note" TEXT,
    "locale" TEXT NOT NULL DEFAULT 'id',
    "status" "PartnerLeadStatus" NOT NULL DEFAULT 'NEW',
    "organizationId" UUID,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PartnerLead_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PartnerLead_status_createdAt_idx" ON "PartnerLead"("status", "createdAt");

CREATE INDEX "PartnerLead_email_idx" ON "PartnerLead"("email");

ALTER TABLE "PartnerLead" ADD CONSTRAINT "PartnerLead_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;
