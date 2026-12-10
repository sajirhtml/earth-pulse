-- CreateTable
CREATE TABLE `AirRegion` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NOT NULL,
    `name` VARCHAR(40) NOT NULL,
    `latitude` DOUBLE NOT NULL,
    `longitude` DOUBLE NOT NULL,
    `radius` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AirRegion_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AirTrafficSample` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `regionId` INTEGER NOT NULL,
    `at` DATETIME(3) NOT NULL,
    `low` INTEGER NOT NULL,
    `mid` INTEGER NOT NULL,
    `high` INTEGER NOT NULL,

    INDEX `AirTrafficSample_regionId_at_idx`(`regionId`, `at`),
    INDEX `AirTrafficSample_at_idx`(`at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `AirRegion` ADD CONSTRAINT `AirRegion_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AirTrafficSample` ADD CONSTRAINT `AirTrafficSample_regionId_fkey` FOREIGN KEY (`regionId`) REFERENCES `AirRegion`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
