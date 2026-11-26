CREATE TABLE `journey_companions` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`journey_id` text NOT NULL,
	`created_by` text NOT NULL,
	`name` text NOT NULL,
	`customer_id` text,
	`deleted_at` text,
	FOREIGN KEY (`journey_id`) REFERENCES `journeys`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `journey_copy_sources` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`journey_id` text NOT NULL,
	`source_share_id` text,
	`source_journey_id` text,
	`provenance` text DEFAULT '{}' NOT NULL,
	FOREIGN KEY (`journey_id`) REFERENCES `journeys`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`source_share_id`) REFERENCES `journey_shares`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `journey_copy_sources_journey_id_unique` ON `journey_copy_sources` (`journey_id`);--> statement-breakpoint
CREATE TABLE `journey_days` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`journey_id` text NOT NULL,
	`created_by` text NOT NULL,
	`local_date` text NOT NULL,
	`timezone` text NOT NULL,
	`intentional_blank` integer DEFAULT 0 NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`visibility` text DEFAULT 'private' NOT NULL,
	`deleted_at` text,
	`client_id` text,
	FOREIGN KEY (`journey_id`) REFERENCES `journeys`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "journey_day_visibility" CHECK("journey_days"."visibility" IN ('private','members'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `journey_day_unique` ON `journey_days` (`journey_id`,`created_by`,`local_date`);--> statement-breakpoint
CREATE TABLE `journey_links` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`journey_id` text NOT NULL,
	`customer_id` text NOT NULL,
	`kind` text NOT NULL,
	`business_id` text NOT NULL,
	`state` text DEFAULT 'planned' NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`journey_id`) REFERENCES `journeys`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "journey_link_state" CHECK("journey_links"."state" IN ('planned','booked','user_recorded','service_completed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `journey_link_unique` ON `journey_links` (`journey_id`,`kind`,`business_id`);--> statement-breakpoint
CREATE TABLE `journey_media` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`customer_id` text NOT NULL,
	`journey_id` text,
	`moment_id` text,
	`name` text DEFAULT '' NOT NULL,
	`mime` text NOT NULL,
	`size` integer DEFAULT 0 NOT NULL,
	`sha256` text,
	`storage_key` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`metadata` text DEFAULT '{}' NOT NULL,
	`deleted_at` text,
	`client_id` text,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`journey_id`) REFERENCES `journeys`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`moment_id`) REFERENCES `moments`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `journey_media_owner_client` ON `journey_media` (`customer_id`,`client_id`);--> statement-breakpoint
CREATE TABLE `journey_media_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`media_id` text NOT NULL,
	`kind` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer DEFAULT 0 NOT NULL,
	`storage_key` text,
	`sha256` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`metadata` text DEFAULT '{}' NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`media_id`) REFERENCES `journey_media`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `journey_media_version_unique` ON `journey_media_versions` (`media_id`,`kind`);--> statement-breakpoint
CREATE TABLE `journey_members` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`journey_id` text NOT NULL,
	`customer_id` text NOT NULL,
	`role` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`journey_id`) REFERENCES `journeys`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "journey_member_role" CHECK("journey_members"."role" IN ('owner','editor','viewer')),
	CONSTRAINT "journey_member_status" CHECK("journey_members"."status" IN ('active','left','removed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `journey_member_unique` ON `journey_members` (`journey_id`,`customer_id`);--> statement-breakpoint
CREATE INDEX `journey_members_user` ON `journey_members` (`customer_id`,`status`,`journey_id`);--> statement-breakpoint
CREATE TABLE `journey_memories` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`customer_id` text NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`source_ids` text DEFAULT '[]' NOT NULL,
	`content` text DEFAULT '{}' NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `journey_shares` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`journey_id` text NOT NULL,
	`customer_id` text NOT NULL,
	`token_hash` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`settings` text DEFAULT '{}' NOT NULL,
	`expires_at` text,
	`revoked_at` text,
	`deleted_at` text,
	FOREIGN KEY (`journey_id`) REFERENCES `journeys`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `journey_shares_token_hash_unique` ON `journey_shares` (`token_hash`);--> statement-breakpoint
CREATE TABLE `journeys` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`customer_id` text NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`color` text DEFAULT 'paper' NOT NULL,
	`destination` text,
	`start_date` text,
	`end_date` text,
	`timezone` text DEFAULT 'Asia/Shanghai' NOT NULL,
	`visibility` text DEFAULT 'private' NOT NULL,
	`deleted_at` text,
	`client_id` text,
	`client_hash` text,
	`source_type` text,
	`source_id` text,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "journey_color" CHECK("journeys"."color" IN ('paper','ocean','coral','sand','moss')),
	CONSTRAINT "journey_visibility" CHECK("journeys"."visibility"='private'),
	CONSTRAINT "journey_date_range" CHECK("journeys"."end_date" IS NULL OR "journeys"."start_date" IS NULL OR "journeys"."end_date">="journeys"."start_date")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `journeys_owner_client` ON `journeys` (`customer_id`,`client_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `journeys_owner_source` ON `journeys` (`customer_id`,`source_type`,`source_id`);--> statement-breakpoint
CREATE INDEX `journeys_owner_updated` ON `journeys` (`customer_id`,`deleted_at`,`updated_at`);--> statement-breakpoint
CREATE TABLE `moment_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`moment_id` text NOT NULL,
	`author_id` text NOT NULL,
	`revision_number` integer NOT NULL,
	`text` text NOT NULL,
	`snapshot` text NOT NULL,
	`kind` text DEFAULT 'user' NOT NULL,
	FOREIGN KEY (`moment_id`) REFERENCES `moments`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`author_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `moment_revision_unique` ON `moment_revisions` (`moment_id`,`revision_number`);--> statement-breakpoint
CREATE TABLE `moments` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`journey_id` text,
	`day_id` text,
	`author_id` text NOT NULL,
	`original_text` text DEFAULT '' NOT NULL,
	`text` text DEFAULT '' NOT NULL,
	`emotion` text,
	`place` text,
	`companions` text DEFAULT '[]' NOT NULL,
	`media_ids` text DEFAULT '[]' NOT NULL,
	`occurred_at` text,
	`local_date` text,
	`timezone` text,
	`time_precision` text DEFAULT 'unknown' NOT NULL,
	`intentional_blank` integer DEFAULT 0 NOT NULL,
	`visibility` text DEFAULT 'private' NOT NULL,
	`deleted_at` text,
	`client_id` text,
	`client_hash` text,
	FOREIGN KEY (`journey_id`) REFERENCES `journeys`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`day_id`) REFERENCES `journey_days`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`author_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "moment_time_precision" CHECK("moments"."time_precision" IN ('exact','day','month','year','unknown')),
	CONSTRAINT "moment_visibility" CHECK("moments"."visibility" IN ('private','members'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `moment_author_client` ON `moments` (`author_id`,`client_id`);--> statement-breakpoint
CREATE INDEX `moments_journey_time` ON `moments` (`journey_id`,`deleted_at`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `moments_author_updated` ON `moments` (`author_id`,`deleted_at`,`updated_at`);