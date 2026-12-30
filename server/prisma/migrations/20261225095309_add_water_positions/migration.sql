-- CreateTable
CREATE TABLE `WaterPosition` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `mmsi` VARCHAR(9) NOT NULL,
    `name` VARCHAR(100) NOT NULL DEFAULT '',
    `typeCode` INTEGER NULL,
    `latitude` DOUBLE NOT NULL,
    `longitude` DOUBLE NOT NULL,
    `speed` DOUBLE NULL,
    `course` DOUBLE NULL,
    `destination` VARCHAR(120) NOT NULL DEFAULT '',
    `observedAt` DATETIME(3) NOT NULL,
    `recordedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `WaterPosition_recordedAt_idx`(`recordedAt`),
    UNIQUE INDEX `WaterPosition_mmsi_observedAt_key`(`mmsi`, `observedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
