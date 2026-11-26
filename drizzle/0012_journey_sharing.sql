CREATE TABLE `journey_share_appeals` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`share_id` text NOT NULL,
	`customer_id` text NOT NULL,
	`reason` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`decision_reason` text,
	`resolved_by` text,
	`resolved_at` text,
	FOREIGN KEY (`share_id`) REFERENCES `journey_shares`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`resolved_by`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "journey_share_appeal_status" CHECK("journey_share_appeals"."status" IN ('pending','restored','rejected'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `journey_share_appeal_pending` ON `journey_share_appeals` (`share_id`) WHERE "journey_share_appeals"."status"='pending';--> statement-breakpoint
CREATE INDEX `journey_share_appeal_created` ON `journey_share_appeals` (`created_at`,`id`);--> statement-breakpoint
CREATE TABLE `journey_share_grants` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`journey_id` text NOT NULL,
	`moment_id` text NOT NULL,
	`moment_version` integer NOT NULL,
	`author_id` text NOT NULL,
	`publisher_id` text NOT NULL,
	`scope` text NOT NULL,
	`mode` text NOT NULL,
	`public_caption` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`expires_at` text NOT NULL,
	`revoked_at` text,
	FOREIGN KEY (`journey_id`) REFERENCES `journeys`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`moment_id`) REFERENCES `moments`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`author_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`publisher_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "journey_share_grant_scope" CHECK("journey_share_grants"."scope" IN ('private','members','link','public')),
	CONSTRAINT "journey_share_grant_mode" CHECK("journey_share_grants"."mode" IN ('caption_only','original')),
	CONSTRAINT "journey_share_grant_status" CHECK("journey_share_grants"."status" IN ('active','revoked'))
);
--> statement-breakpoint
CREATE INDEX `journey_share_grant_received` ON `journey_share_grants` (`publisher_id`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `journey_share_grant_created` ON `journey_share_grants` (`author_id`,`created_at`,`id`);--> statement-breakpoint
CREATE TABLE `journey_share_reports` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`share_id` text NOT NULL,
	`reporter_id` text,
	`client_id` text NOT NULL,
	`body_hash` text NOT NULL,
	`reason` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	FOREIGN KEY (`share_id`) REFERENCES `journey_shares`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`reporter_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `journey_share_report_client` ON `journey_share_reports` (`share_id`,`client_id`);--> statement-breakpoint
CREATE INDEX `journey_share_report_created` ON `journey_share_reports` (`created_at`,`id`);--> statement-breakpoint
ALTER TABLE `journey_shares` ADD `title` text DEFAULT '一段旅程' NOT NULL;--> statement-breakpoint
ALTER TABLE `journey_shares` ADD `scope` text DEFAULT 'private' NOT NULL;--> statement-breakpoint
ALTER TABLE `journey_shares` ADD `source_mode` text DEFAULT 'journey' NOT NULL;--> statement-breakpoint
ALTER TABLE `journey_shares` ADD `selection` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `journey_shares` ADD `snapshot` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `journey_shares` ADD `public_token` text;--> statement-breakpoint
ALTER TABLE `journey_shares` ADD `preview_hash` text;--> statement-breakpoint
ALTER TABLE `journey_shares` ADD `published_at` text;--> statement-breakpoint
ALTER TABLE `journey_shares` ADD `moderation_reason` text;