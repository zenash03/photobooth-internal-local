-- AlterTable
ALTER TABLE "FrameDesign" ADD COLUMN     "isTemplate" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "FrameDesign_isTemplate_organizationId_idx" ON "FrameDesign"("isTemplate", "organizationId");
