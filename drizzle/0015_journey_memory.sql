CREATE TABLE `journey_exports` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`customer_id` text NOT NULL,
	`journey_id` text,
	`status` text DEFAULT 'ready' NOT NULL,
	`format` text NOT NULL,
	`include_media` integer DEFAULT 0 NOT NULL,
	`expires_at` text NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`journey_id`) REFERENCES `journeys`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "journey_export_status" CHECK("journey_exports"."status" IN ('ready','revoked')),
	CONSTRAINT "journey_export_format" CHECK("journey_exports"."format" IN ('json','zip')),
	CONSTRAINT "journey_export_media" CHECK("journey_exports"."include_media" IN (0,1) AND ("journey_exports"."format"='zip' OR "journey_exports"."include_media"=0))
);
--> statement-breakpoint
CREATE INDEX `journey_export_owner` ON `journey_exports` (`customer_id`,`created_at`,`id`);--> statement-breakpoint
CREATE TABLE `journey_memory_reminders` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`customer_id` text NOT NULL,
	`local_date` text NOT NULL,
	`notification_id` text NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`notification_id`) REFERENCES `notification_records`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `journey_memory_reminder_day` ON `journey_memory_reminders` (`customer_id`,`local_date`);--> statement-breakpoint
CREATE TABLE `journey_memory_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`customer_id` text NOT NULL,
	`learning_enabled` integer DEFAULT 0 NOT NULL,
	`notifications_enabled` integer DEFAULT 0 NOT NULL,
	`quiet_enabled` integer DEFAULT 1 NOT NULL,
	`quiet_start` text DEFAULT '22:00' NOT NULL,
	`quiet_end` text DEFAULT '08:00' NOT NULL,
	`timezone` text DEFAULT 'Asia/Shanghai' NOT NULL,
	`preferences` text DEFAULT '{"places":[],"interests":[],"excluded_places":[]}' NOT NULL,
	`last_evaluated_at` text,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "journey_memory_settings_booleans" CHECK("journey_memory_settings"."learning_enabled" IN (0,1) AND "journey_memory_settings"."notifications_enabled" IN (0,1) AND "journey_memory_settings"."quiet_enabled" IN (0,1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `journey_memory_settings_customer_id_unique` ON `journey_memory_settings` (`customer_id`);--> statement-breakpoint
CREATE INDEX `journey_memory_settings_due` ON `journey_memory_settings` (`notifications_enabled`,`last_evaluated_at`);--> statement-breakpoint
ALTER TABLE `journey_memories` ADD `mode` text DEFAULT 'legacy' NOT NULL;--> statement-breakpoint
ALTER TABLE `journey_memories` ADD `generated_at` text;--> statement-breakpoint
ALTER TABLE `journey_memories` ADD `edited_at` text;--> statement-breakpoint
ALTER TABLE `journey_memories` ADD `client_id` text;--> statement-breakpoint
ALTER TABLE `journey_memories` ADD `client_hash` text;--> statement-breakpoint
CREATE UNIQUE INDEX `journey_memory_owner_client` ON `journey_memories` (`customer_id`,`client_id`);--> statement-breakpoint
CREATE INDEX `journey_memory_owner_created` ON `journey_memories` (`customer_id`,`deleted_at`,`created_at`,`id`);