CREATE TABLE `journey_service_favorites` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`customer_id` text NOT NULL,
	`kind` text NOT NULL,
	`business_id` text NOT NULL,
	`resource_snapshot` text DEFAULT '{}' NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "journey_service_favorite_kind" CHECK("journey_service_favorites"."kind" IN ('sku','tour_product'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `journey_service_favorite_owner` ON `journey_service_favorites` (`customer_id`,`kind`,`business_id`);--> statement-breakpoint
CREATE INDEX `journey_service_favorite_created` ON `journey_service_favorites` (`customer_id`,`created_at`,`id`);--> statement-breakpoint
DROP INDEX `journey_link_unique`;--> statement-breakpoint
ALTER TABLE `journey_links` ADD `moment_id` text REFERENCES moments(id);--> statement-breakpoint
ALTER TABLE `journey_links` ADD `anchor_key` text DEFAULT 'journey' NOT NULL;--> statement-breakpoint
ALTER TABLE `journey_links` ADD `resource_snapshot` text DEFAULT '{}' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `journey_link_unique` ON `journey_links` (`journey_id`,`customer_id`,`anchor_key`,`kind`,`business_id`);