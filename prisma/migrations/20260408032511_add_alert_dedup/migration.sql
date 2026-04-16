-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Alert" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "severity" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "source" TEXT,
    "jobId" TEXT,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" DATETIME,
    "dedupKey" TEXT,
    "dedupCount" INTEGER NOT NULL DEFAULT 1
);
INSERT INTO "new_Alert" ("createdAt", "id", "isRead", "jobId", "message", "readAt", "severity", "source", "title") SELECT "createdAt", "id", "isRead", "jobId", "message", "readAt", "severity", "source", "title" FROM "Alert";
DROP TABLE "Alert";
ALTER TABLE "new_Alert" RENAME TO "Alert";
CREATE INDEX "Alert_severity_idx" ON "Alert"("severity");
CREATE INDEX "Alert_isRead_idx" ON "Alert"("isRead");
CREATE INDEX "Alert_createdAt_idx" ON "Alert"("createdAt");
CREATE INDEX "Alert_dedupKey_idx" ON "Alert"("dedupKey");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
