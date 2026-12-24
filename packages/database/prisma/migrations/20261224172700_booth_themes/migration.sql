-- AlterTable
ALTER TABLE "Photobox" ADD COLUMN     "boothThemeId" UUID;

-- CreateTable
CREATE TABLE "BoothTheme" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "document" JSONB NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdById" UUID,
    "updatedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BoothTheme_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BoothTheme_organizationId_isDefault_idx" ON "BoothTheme"("organizationId", "isDefault");

-- AddForeignKey
ALTER TABLE "Photobox" ADD CONSTRAINT "Photobox_boothThemeId_fkey" FOREIGN KEY ("boothThemeId") REFERENCES "BoothTheme"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoothTheme" ADD CONSTRAINT "BoothTheme_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- One default look per business.
CREATE UNIQUE INDEX "BoothTheme_one_default_per_org" ON "BoothTheme"("organizationId") WHERE "isDefault";
