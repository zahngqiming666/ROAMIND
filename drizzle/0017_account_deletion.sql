CREATE TABLE `account_deletions` (
 `id` text PRIMARY KEY NOT NULL, `created_at` text NOT NULL, `updated_at` text NOT NULL,
 `version` integer DEFAULT 1 NOT NULL, `customer_id` text NOT NULL REFERENCES customers(id),
 `status` text DEFAULT 'pending' NOT NULL CONSTRAINT `account_deletion_status` CHECK(status IN ('pending','cancelled','processing','completed')),
 `reason` text DEFAULT 'skip' NOT NULL, `requested_at` text NOT NULL, `delete_after` text NOT NULL,
 `started_at` text, `completed_at` text, `attempts` integer DEFAULT 0 NOT NULL,
 `next_attempt_at` text, `last_error` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `account_deletion_customer` ON `account_deletions` (`customer_id`);
--> statement-breakpoint
CREATE INDEX `account_deletion_due` ON `account_deletions` (`status`,`delete_after`,`next_attempt_at`);
--> statement-breakpoint
CREATE TABLE `account_media_writes` (
 `id` text PRIMARY KEY NOT NULL, `created_at` text NOT NULL, `updated_at` text NOT NULL,
 `version` integer DEFAULT 1 NOT NULL, `customer_id` text NOT NULL REFERENCES customers(id),
 `storage_key` text NOT NULL, `status` text DEFAULT 'pending' NOT NULL CONSTRAINT `account_media_write_status` CHECK(status IN ('pending','settled')),
 `lease_until` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `account_media_write_owner` ON `account_media_writes` (`customer_id`,`status`,`lease_until`);
