CREATE TABLE `journey_media_chunks` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`media_id` text NOT NULL,
	`chunk_index` integer NOT NULL,
	`size` integer NOT NULL,
	`sha256` text NOT NULL,
	`storage_key` text NOT NULL,
	FOREIGN KEY (`media_id`) REFERENCES `journey_media`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `journey_media_chunk_unique` ON `journey_media_chunks` (`media_id`,`chunk_index`);--> statement-breakpoint
CREATE TABLE `journey_media_clients` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`customer_id` text NOT NULL,
	`client_id` text NOT NULL,
	`media_id` text NOT NULL,
	`request_hash` text NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`media_id`) REFERENCES `journey_media`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `journey_media_client_unique` ON `journey_media_clients` (`customer_id`,`client_id`);--> statement-breakpoint
CREATE TABLE `journey_media_objects` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`customer_id` text NOT NULL,
	`media_id` text NOT NULL,
	`storage_key` text NOT NULL,
	`kind` text NOT NULL,
	`size` integer NOT NULL,
	`sha256` text NOT NULL,
	`status` text DEFAULT 'staging' NOT NULL,
	`lease_until` text NOT NULL,
	`retired_at` text,
	`attempts` integer DEFAULT 0 NOT NULL,
	`next_attempt_at` text NOT NULL,
	`last_error` text,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`media_id`) REFERENCES `journey_media`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "journey_media_object_status" CHECK("journey_media_objects"."status" IN ('staging','active','retired','deleted'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `journey_media_object_key` ON `journey_media_objects` (`storage_key`);--> statement-breakpoint
CREATE INDEX `journey_media_object_cleanup` ON `journey_media_objects` (`status`,`next_attempt_at`);--> statement-breakpoint
CREATE TABLE `journey_media_uploads` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`media_id` text NOT NULL,
	`customer_id` text NOT NULL,
	`chunk_size` integer NOT NULL,
	`expires_at` text NOT NULL,
	`last_error` text,
	FOREIGN KEY (`media_id`) REFERENCES `journey_media`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `journey_media_upload_unique` ON `journey_media_uploads` (`media_id`);--> statement-breakpoint
CREATE INDEX `journey_media_upload_expiry` ON `journey_media_uploads` (`expires_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `journey_media_active_content` ON `journey_media` (`customer_id`,`sha256`,`size`,`mime`) WHERE "journey_media"."deleted_at" IS NULL AND "journey_media"."status" IN ('uploading','ready');