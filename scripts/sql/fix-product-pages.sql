-- The one line that puts the product pages back.
--
-- Collections were given an seoIndex column in the code before the database
-- had one. Every product page asks a collection about itself, so the missing
-- column answered 500 — on the shop, while it was open. Creating a collection
-- failed for the same reason.
--
-- Paste this into phpMyAdmin → SQL and press Go. It takes a moment, needs no
-- rebuild, and the pages come back as soon as it finishes.
--
-- "auto" is what the site did before the column existed: a shelf with products
-- on it asks to be listed in search, an empty one does not. So nothing changes
-- behaviour — the column simply exists now.
--
-- This one statement is also the first line of add-newsletter.sql's work.
-- Running both is fine; the second will say the column is already there and
-- carry on.

ALTER TABLE `collections`
  ADD COLUMN IF NOT EXISTS `seoIndex` VARCHAR(12) NOT NULL DEFAULT 'auto';
