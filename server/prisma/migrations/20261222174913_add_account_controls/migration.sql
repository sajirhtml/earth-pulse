-- AlterTable
ALTER TABLE `User` ADD COLUMN `lastLoginAt` DATETIME(3) NULL,
    ADD COLUMN `sessionVersion` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `suspendedAt` DATETIME(3) NULL,
    ADD COLUMN `temporaryPasswordUntil` DATETIME(3) NULL;
