-- One table for the notifications of every module. It replaces AirNotification.
CREATE TABLE `Notification` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NOT NULL,
    `module` VARCHAR(10) NULL,
    `target` VARCHAR(100) NULL,
    `title` VARCHAR(120) NOT NULL,
    `body` VARCHAR(1000) NOT NULL DEFAULT '',
    `read` BOOLEAN NOT NULL DEFAULT false,
    `at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Notification_userId_at_idx`(`userId`, `at`),
    INDEX `Notification_at_idx`(`at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `Notification` ADD CONSTRAINT `Notification_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Keep the ones people already have. The old table only pointed at the watchlist entry, so the
-- text is written out here: the nickname, or else the callsign, registration or ICAO address.
INSERT INTO `Notification` (`userId`, `module`, `target`, `title`, `body`, `read`, `at`)
SELECT
    w.`userId`,
    'air',
    w.`icao24`,
    CONCAT(COALESCE(NULLIF(w.`nickname`, ''), NULLIF(w.`callsign`, ''), NULLIF(w.`registration`, ''), w.`icao24`), ' is active'),
    IF(n.`onGround`, 'On the ground', 'In the air'),
    n.`read`,
    n.`at`
FROM `AirNotification` n
JOIN `AirWatchlist` w ON w.`id` = n.`watchId`
ORDER BY n.`id`;

DROP TABLE `AirNotification`;
