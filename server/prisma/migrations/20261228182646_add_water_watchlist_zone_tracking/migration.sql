-- CreateTable
CREATE TABLE `WaterWatchlist` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NOT NULL,
    `mmsi` VARCHAR(9) NOT NULL,
    `name` VARCHAR(100) NOT NULL DEFAULT '',
    `notes` VARCHAR(1000) NOT NULL DEFAULT '',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `WaterWatchlist_mmsi_idx`(`mmsi`),
    UNIQUE INDEX `WaterWatchlist_userId_mmsi_key`(`userId`, `mmsi`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `WaterZonePresence` (
    `zoneId` INTEGER NOT NULL,
    `mmsi` VARCHAR(9) NOT NULL,
    `name` VARCHAR(100) NOT NULL DEFAULT '',
    `typeCode` INTEGER NULL,
    `latitude` DOUBLE NOT NULL,
    `longitude` DOUBLE NOT NULL,
    `inside` BOOLEAN NOT NULL DEFAULT true,
    `observedAt` DATETIME(3) NOT NULL,

    INDEX `WaterZonePresence_mmsi_idx`(`mmsi`),
    PRIMARY KEY (`zoneId`, `mmsi`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `WaterZoneEvent` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `zoneId` INTEGER NOT NULL,
    `mmsi` VARCHAR(9) NOT NULL,
    `name` VARCHAR(100) NOT NULL DEFAULT '',
    `typeCode` INTEGER NULL,
    `event` VARCHAR(5) NOT NULL,
    `latitude` DOUBLE NOT NULL,
    `longitude` DOUBLE NOT NULL,
    `observedAt` DATETIME(3) NOT NULL,

    INDEX `WaterZoneEvent_zoneId_observedAt_idx`(`zoneId`, `observedAt`),
    INDEX `WaterZoneEvent_mmsi_observedAt_idx`(`mmsi`, `observedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `WaterZoneTrafficSample` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `zoneId` INTEGER NOT NULL,
    `at` DATETIME(3) NOT NULL,
    `cargo` INTEGER NOT NULL,
    `tanker` INTEGER NOT NULL,
    `passenger` INTEGER NOT NULL,
    `fishing` INTEGER NOT NULL,
    `other` INTEGER NOT NULL,
    `unknown` INTEGER NOT NULL,

    INDEX `WaterZoneTrafficSample_at_idx`(`at`),
    UNIQUE INDEX `WaterZoneTrafficSample_zoneId_at_key`(`zoneId`, `at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `WaterWatchlist` ADD CONSTRAINT `WaterWatchlist_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `WaterZonePresence` ADD CONSTRAINT `WaterZonePresence_zoneId_fkey` FOREIGN KEY (`zoneId`) REFERENCES `WaterZone`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `WaterZoneEvent` ADD CONSTRAINT `WaterZoneEvent_zoneId_fkey` FOREIGN KEY (`zoneId`) REFERENCES `WaterZone`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `WaterZoneTrafficSample` ADD CONSTRAINT `WaterZoneTrafficSample_zoneId_fkey` FOREIGN KEY (`zoneId`) REFERENCES `WaterZone`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
