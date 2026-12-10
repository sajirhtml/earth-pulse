-- CreateTable
CREATE TABLE `AirNotification` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `watchId` INTEGER NOT NULL,
    `at` DATETIME(3) NOT NULL,
    `onGround` BOOLEAN NOT NULL DEFAULT false,
    `read` BOOLEAN NOT NULL DEFAULT false,

    INDEX `AirNotification_watchId_idx`(`watchId`),
    INDEX `AirNotification_at_idx`(`at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `AirNotification` ADD CONSTRAINT `AirNotification_watchId_fkey` FOREIGN KEY (`watchId`) REFERENCES `AirWatchlist`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
