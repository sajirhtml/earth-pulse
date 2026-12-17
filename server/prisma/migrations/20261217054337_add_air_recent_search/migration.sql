-- CreateTable
CREATE TABLE `AirRecentSearch` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NOT NULL,
    `icao24` VARCHAR(6) NOT NULL,
    `callsign` VARCHAR(10) NOT NULL DEFAULT '',
    `registration` VARCHAR(12) NOT NULL DEFAULT '',
    `searchedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AirRecentSearch_userId_searchedAt_idx`(`userId`, `searchedAt`),
    UNIQUE INDEX `AirRecentSearch_userId_icao24_key`(`userId`, `icao24`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `AirRecentSearch` ADD CONSTRAINT `AirRecentSearch_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
