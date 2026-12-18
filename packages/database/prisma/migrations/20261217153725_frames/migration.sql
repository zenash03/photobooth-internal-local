-- CreateEnum
CREATE TYPE "FrameFormat" AS ENUM ('STRIP', 'POSTCARD');

-- CreateEnum
CREATE TYPE "FrameAudience" AS ENUM ('ALL', 'SELECTED');

-- CreateTable
CREATE TABLE "Frame" (
    "id" UUID NOT NULL,
    "organizationId" UUID,
    "name" TEXT NOT NULL,
    "format" "FrameFormat" NOT NULL,
    "slots" JSONB NOT NULL,
    "overlayPng" BYTEA NOT NULL,
    "previewPng" BYTEA NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "audience" "FrameAudience" NOT NULL DEFAULT 'ALL',
    "archivedAt" TIMESTAMP(3),
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Frame_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FrameAudienceOrganization" (
    "frameId" UUID NOT NULL,
    "organizationId" UUID NOT NULL,

    CONSTRAINT "FrameAudienceOrganization_pkey" PRIMARY KEY ("frameId","organizationId")
);

-- CreateTable
CREATE TABLE "FrameUse" (
    "frameId" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "photoboxIds" UUID[],
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FrameUse_pkey" PRIMARY KEY ("frameId","organizationId")
);

-- CreateIndex
CREATE INDEX "Frame_organizationId_idx" ON "Frame"("organizationId");

-- CreateIndex
CREATE INDEX "FrameAudienceOrganization_organizationId_idx" ON "FrameAudienceOrganization"("organizationId");

-- CreateIndex
CREATE INDEX "FrameUse_organizationId_idx" ON "FrameUse"("organizationId");

-- AddForeignKey
ALTER TABLE "Frame" ADD CONSTRAINT "Frame_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FrameAudienceOrganization" ADD CONSTRAINT "FrameAudienceOrganization_frameId_fkey" FOREIGN KEY ("frameId") REFERENCES "Frame"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FrameAudienceOrganization" ADD CONSTRAINT "FrameAudienceOrganization_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FrameUse" ADD CONSTRAINT "FrameUse_frameId_fkey" FOREIGN KEY ("frameId") REFERENCES "Frame"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FrameUse" ADD CONSTRAINT "FrameUse_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
