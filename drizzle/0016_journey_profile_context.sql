-- Additive migration: old clients keep default false and can ignore treasures.
-- Application rollback keeps these additive columns/tables; no history rewrite.
ALTER TABLE `moments` ADD `location_pending` integer DEFAULT 0 NOT NULL CONSTRAINT `moment_location_pending` CHECK (`location_pending` IN (0,1));
--> statement-breakpoint
CREATE INDEX `moments_author_pending` ON `moments` (`author_id`,`location_pending`,`deleted_at`,`created_at`,`id`);
--> statement-breakpoint
CREATE TABLE `journey_treasures` (
 `id` text PRIMARY KEY NOT NULL,
 `created_at` text NOT NULL,
 `updated_at` text NOT NULL,
 `version` integer DEFAULT 1 NOT NULL,
 `customer_id` text NOT NULL,
 `journey_id` text NOT NULL,
 `deleted_at` text,
 FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
 FOREIGN KEY (`journey_id`) REFERENCES `journeys`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `journey_treasures_owner_journey` ON `journey_treasures` (`customer_id`,`journey_id`);
--> statement-breakpoint
CREATE INDEX `journey_treasures_owner_created` ON `journey_treasures` (`customer_id`,`deleted_at`,`created_at`,`id`);
