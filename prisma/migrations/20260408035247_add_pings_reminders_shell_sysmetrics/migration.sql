-- CreateTable
CREATE TABLE "PingCheck" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "intervalMinutes" INTEGER NOT NULL DEFAULT 5,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "lastCheckedAt" DATETIME,
    "lastStatus" TEXT NOT NULL DEFAULT 'unknown',
    "consecutiveFails" INTEGER NOT NULL DEFAULT 0,
    "createdBy" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Reminder" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "message" TEXT NOT NULL,
    "fireAt" DATETIME NOT NULL,
    "fired" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "SafeCommand" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "command" TEXT NOT NULL,
    "description" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "SysMetric" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cpuPct" REAL NOT NULL,
    "ramPct" REAL NOT NULL,
    "diskPct" REAL NOT NULL,
    "tempC" REAL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "PingCheck_name_key" ON "PingCheck"("name");

-- CreateIndex
CREATE INDEX "PingCheck_enabled_idx" ON "PingCheck"("enabled");

-- CreateIndex
CREATE INDEX "Reminder_fired_idx" ON "Reminder"("fired");

-- CreateIndex
CREATE INDEX "Reminder_fireAt_idx" ON "Reminder"("fireAt");

-- CreateIndex
CREATE UNIQUE INDEX "SafeCommand_name_key" ON "SafeCommand"("name");

-- CreateIndex
CREATE INDEX "SysMetric_createdAt_idx" ON "SysMetric"("createdAt");
