-- Hash-only device logout receipts. These rows never authorize any request.
CREATE TABLE `account_deletion_revocations` (
 `id` text PRIMARY KEY NOT NULL,
 `created_at` text NOT NULL,
 `updated_at` text NOT NULL,
 `version` integer DEFAULT 1 NOT NULL,
 `token_hash` text NOT NULL,
 `customer_id` text NOT NULL REFERENCES customers(id),
 `terminal_at` text,
 `expires_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `account_deletion_token_hash` ON `account_deletion_revocations` (`token_hash`);
--> statement-breakpoint
CREATE INDEX `account_deletion_receipt_expiry` ON `account_deletion_revocations` (`customer_id`,`expires_at`);
