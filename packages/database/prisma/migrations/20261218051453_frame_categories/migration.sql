-- AlterTable
ALTER TABLE "Frame" ADD COLUMN     "categories" TEXT[] DEFAULT ARRAY[]::TEXT[];
