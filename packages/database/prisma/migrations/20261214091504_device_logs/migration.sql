-- CreateEnum
CREATE TYPE "LogLevel" AS ENUM ('DEBUG', 'INFO', 'WARN', 'ERROR', 'FATAL');

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "dedupeKey" TEXT,
ADD COLUMN     "lastOccurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "occurrences" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "DeviceLog" (
    "id" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "level" "LogLevel" NOT NULL,
    "source" TEXT,
    "event" TEXT,
    "code" TEXT,
    "message" TEXT NOT NULL,
    "sessionId" TEXT,
    "context" JSONB,

    CONSTRAINT "DeviceLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DeviceLog_organizationId_at_idx" ON "DeviceLog"("organizationId", "at");

-- CreateIndex
CREATE INDEX "DeviceLog_deviceId_at_idx" ON "DeviceLog"("deviceId", "at");

-- CreateIndex
CREATE INDEX "DeviceLog_deviceId_event_at_idx" ON "DeviceLog"("deviceId", "event", "at");

-- CreateIndex
CREATE INDEX "DeviceLog_at_idx" ON "DeviceLog"("at");

-- CreateIndex
CREATE UNIQUE INDEX "DeviceLog_deviceId_clientId_key" ON "DeviceLog"("deviceId", "clientId");

-- CreateIndex
CREATE INDEX "Notification_deviceId_dedupeKey_createdAt_idx" ON "Notification"("deviceId", "dedupeKey", "createdAt");

-- AddForeignKey
ALTER TABLE "DeviceLog" ADD CONSTRAINT "DeviceLog_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "Device"("id") ON DELETE CASCADE ON UPDATE CASCADE;
