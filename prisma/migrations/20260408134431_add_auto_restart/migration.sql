-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_WatchedProcess" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "command" TEXT NOT NULL,
    "restartCommand" TEXT,
    "autoRestart" BOOLEAN NOT NULL DEFAULT false,
    "restartCount" INTEGER NOT NULL DEFAULT 0,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "lastSeen" DATETIME,
    "lastRestart" DATETIME,
    "userId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_WatchedProcess" ("command", "createdAt", "enabled", "id", "lastSeen", "name", "userId") SELECT "command", "createdAt", "enabled", "id", "lastSeen", "name", "userId" FROM "WatchedProcess";
DROP TABLE "WatchedProcess";
ALTER TABLE "new_WatchedProcess" RENAME TO "WatchedProcess";
CREATE UNIQUE INDEX "WatchedProcess_name_key" ON "WatchedProcess"("name");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
