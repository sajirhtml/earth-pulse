/*
  Warnings:

  - You are about to drop the column `category` on the `airregion` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE `airregion` DROP COLUMN `category`;

-- AlterTable
ALTER TABLE `landplace` ADD COLUMN `category` VARCHAR(20) NOT NULL DEFAULT 'other';
