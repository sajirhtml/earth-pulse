-- CreateTable
CREATE TABLE `AirPosition` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `icao24` VARCHAR(6) NOT NULL,
    `at` DATETIME(3) NOT NULL,
    `latitude` DOUBLE NOT NULL,
    `longitude` DOUBLE NOT NULL,
    `altitude` DOUBLE NULL,
    `speed` DOUBLE NULL,
    `heading` DOUBLE NULL,
    `onGround` BOOLEAN NOT NULL DEFAULT false,

    INDEX `AirPosition_at_idx`(`at`),
    UNIQUE INDEX `AirPosition_icao24_at_key`(`icao24`, `at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
