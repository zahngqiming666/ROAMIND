CREATE TABLE `journey_copy_previews` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`customer_id` text NOT NULL,
	`template_id` text NOT NULL,
	`template_version` integer NOT NULL,
	`content` text NOT NULL,
	`service_snapshots` text DEFAULT '{}' NOT NULL,
	`preview_hash` text NOT NULL,
	`request_hash` text NOT NULL,
	`expires_at` text NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`template_id`) REFERENCES `journey_copy_templates`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `journey_copy_preview_owner` ON `journey_copy_previews` (`customer_id`,`created_at`,`id`);--> statement-breakpoint
CREATE TABLE `journey_copy_templates` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`share_id` text NOT NULL,
	`journey_id` text NOT NULL,
	`plan_id` text NOT NULL,
	`customer_id` text NOT NULL,
	`generation` integer DEFAULT 0 NOT NULL,
	`plan_version` integer NOT NULL,
	`share_version` integer NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`selection` text NOT NULL,
	`snapshot` text NOT NULL,
	`service_snapshots` text DEFAULT '{}' NOT NULL,
	`preview_hash` text NOT NULL,
	`preview_expires_at` text NOT NULL,
	`allowed_at` text,
	`revoked_at` text,
	FOREIGN KEY (`share_id`) REFERENCES `journey_shares`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`journey_id`) REFERENCES `journeys`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`plan_id`) REFERENCES `journey_plans`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "journey_copy_template_status" CHECK("journey_copy_templates"."status" IN ('draft','allowed','revoked'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `journey_copy_template_active` ON `journey_copy_templates` (`share_id`) WHERE "journey_copy_templates"."status"='allowed';--> statement-breakpoint
CREATE INDEX `journey_copy_template_owner` ON `journey_copy_templates` (`customer_id`,`created_at`,`id`);--> statement-breakpoint
CREATE TABLE `journey_plans` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`journey_id` text NOT NULL,
	`customer_id` text NOT NULL,
	`content` text DEFAULT '{}' NOT NULL,
	`service_snapshots` text DEFAULT '{}' NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`journey_id`) REFERENCES `journeys`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `journey_plans_journey_id_unique` ON `journey_plans` (`journey_id`);--> statement-breakpoint
CREATE INDEX `journey_plan_owner` ON `journey_plans` (`customer_id`,`updated_at`);--> statement-breakpoint
ALTER TABLE `journey_copy_sources` ADD `customer_id` text REFERENCES customers(id);--> statement-breakpoint
ALTER TABLE `journey_copy_sources` ADD `root_journey_id` text;--> statement-breakpoint
ALTER TABLE `journey_copy_sources` ADD `root_share_id` text;--> statement-breakpoint
ALTER TABLE `journey_copy_sources` ADD `template_id` text REFERENCES journey_copy_templates(id);--> statement-breakpoint
ALTER TABLE `journey_copy_sources` ADD `template_version` integer;--> statement-breakpoint
ALTER TABLE `journey_copy_sources` ADD `client_id` text;--> statement-breakpoint
ALTER TABLE `journey_copy_sources` ADD `request_hash` text;--> statement-breakpoint
CREATE UNIQUE INDEX `journey_copy_owner_client` ON `journey_copy_sources` (`customer_id`,`client_id`);--> statement-breakpoint
CREATE INDEX `journey_copy_template_created` ON `journey_copy_sources` (`template_id`,`created_at`);