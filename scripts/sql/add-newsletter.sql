-- Newsletter and email campaigns.
--
-- Run this once, in phpMyAdmin or any MySQL client. It creates five new
-- tables and adds one column each to invoice_payments and collections. It
-- changes nothing else and deletes nothing, so there is nothing to undo.
--
-- Deliberately not `prisma db push`: the schema has unrelated drift in it
-- (three tables whose updatedAt defaults differ from the model) and a push
-- would quietly apply those too. This is only what is wanted.
--
-- Until it is run, the newsletter screens say so and refuse to send.
--
-- Safe to run twice, with one caveat at the bottom. Every statement that can
-- say IF NOT EXISTS does, so a second run reports warnings and changes
-- nothing — which matters when this is pasted into phpMyAdmin by hand and
-- something stops halfway.

-- AlterTable
ALTER TABLE `invoice_payments` ADD COLUMN IF NOT EXISTS `shipTo` JSON NULL;

-- AlterTable
-- Whether a collection may be listed in search results. "auto" is what the
-- site did before this column existed, so every shelf keeps behaving exactly
-- as it does today until somebody changes one.
ALTER TABLE `collections` ADD COLUMN IF NOT EXISTS `seoIndex` VARCHAR(12) NOT NULL DEFAULT 'auto';

-- CreateTable
CREATE TABLE IF NOT EXISTS `subscribers` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(190) NOT NULL,
    `name` VARCHAR(120) NOT NULL DEFAULT '',
    `status` ENUM('SUBSCRIBED', 'UNSUBSCRIBED', 'BOUNCED', 'COMPLAINED') NOT NULL DEFAULT 'SUBSCRIBED',
    `source` VARCHAR(24) NOT NULL,
    `basis` VARCHAR(120) NOT NULL DEFAULT 'Existing customer relationship',
    `since` DATETIME(3) NULL,
    `token` VARCHAR(48) NOT NULL,
    `unsubscribedAt` DATETIME(3) NULL,
    `bounces` INTEGER NOT NULL DEFAULT 0,
    `lastSentAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `subscribers_email_key`(`email`),
    UNIQUE INDEX `subscribers_token_key`(`token`),
    INDEX `subscribers_status_idx`(`status`),
    INDEX `subscribers_source_idx`(`source`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE IF NOT EXISTS `suppressions` (
    `email` VARCHAR(190) NOT NULL,
    `reason` VARCHAR(24) NOT NULL,
    `note` VARCHAR(255) NULL,
    `at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`email`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE IF NOT EXISTS `campaigns` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(160) NOT NULL,
    `subject` VARCHAR(200) NOT NULL DEFAULT '',
    `preheader` VARCHAR(200) NOT NULL DEFAULT '',
    `blocks` JSON NULL,
    `html` LONGTEXT NULL,
    `status` ENUM('DRAFT', 'SCHEDULED', 'SENDING', 'SENT', 'PAUSED', 'FAILED') NOT NULL DEFAULT 'DRAFT',
    `scheduledAt` DATETIME(3) NULL,
    `startedAt` DATETIME(3) NULL,
    `finishedAt` DATETIME(3) NULL,
    `fromName` VARCHAR(120) NOT NULL DEFAULT '',
    `fromEmail` VARCHAR(160) NOT NULL DEFAULT '',
    `replyTo` VARCHAR(160) NOT NULL DEFAULT '',
    `audience` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `campaigns_status_scheduledAt_idx`(`status`, `scheduledAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE IF NOT EXISTS `campaign_sends` (
    `id` VARCHAR(191) NOT NULL,
    `campaignId` VARCHAR(191) NOT NULL,
    `subscriberId` VARCHAR(191) NOT NULL,
    `email` VARCHAR(190) NOT NULL,
    `status` ENUM('QUEUED', 'SENT', 'FAILED', 'BOUNCED', 'SKIPPED') NOT NULL DEFAULT 'QUEUED',
    `error` VARCHAR(255) NULL,
    `sentAt` DATETIME(3) NULL,
    `openedAt` DATETIME(3) NULL,
    `opens` INTEGER NOT NULL DEFAULT 0,
    `clickedAt` DATETIME(3) NULL,
    `clicks` INTEGER NOT NULL DEFAULT 0,
    `token` VARCHAR(48) NOT NULL,

    UNIQUE INDEX `campaign_sends_token_key`(`token`),
    INDEX `campaign_sends_campaignId_status_idx`(`campaignId`, `status`),
    UNIQUE INDEX `campaign_sends_campaignId_subscriberId_key`(`campaignId`, `subscriberId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE IF NOT EXISTS `campaign_clicks` (
    `id` VARCHAR(191) NOT NULL,
    `sendId` VARCHAR(191) NOT NULL,
    `url` VARCHAR(512) NOT NULL,
    `at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `campaign_clicks_sendId_idx`(`sendId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
--
-- These two are the exception to "safe to run twice". MariaDB will not accept
-- IF NOT EXISTS after ADD CONSTRAINT — it only takes it after FOREIGN KEY,
-- and writing it the first way is a syntax error that stops the whole script
-- at the last hurdle, which is exactly what happened the first time this ran.
--
-- So they are left plain. Running them a second time reports
-- "Duplicate key name" and changes nothing, which is noise rather than
-- damage: it means the key is already there.
ALTER TABLE `campaign_sends` ADD CONSTRAINT `campaign_sends_campaignId_fkey` FOREIGN KEY (`campaignId`) REFERENCES `campaigns`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `campaign_sends` ADD CONSTRAINT `campaign_sends_subscriberId_fkey` FOREIGN KEY (`subscriberId`) REFERENCES `subscribers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

