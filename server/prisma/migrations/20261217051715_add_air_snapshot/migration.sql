-- CreateTable
CREATE TABLE `AirSnapshot` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `latitude` DOUBLE NOT NULL,
    `longitude` DOUBLE NOT NULL,
    `radius` INTEGER NOT NULL,
    `source` VARCHAR(20) NOT NULL,
    `aircraft` JSON NOT NULL,
    `fetchedAt` DATETIME(3) NOT NULL,

    INDEX `AirSnapshot_fetchedAt_idx`(`fetchedAt`),
    UNIQUE INDEX `AirSnapshot_latitude_longitude_radius_key`(`latitude`, `longitude`, `radius`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
