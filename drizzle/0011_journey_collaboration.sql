CREATE TABLE `journey_invitations` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`journey_id` text NOT NULL,
	`inviter_id` text NOT NULL,
	`target_customer_id` text NOT NULL,
	`role` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`expires_at` text NOT NULL,
	`accepted_at` text,
	`revoked_at` text,
	FOREIGN KEY (`journey_id`) REFERENCES `journeys`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`inviter_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`target_customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "journey_invitation_role" CHECK("journey_invitations"."role" IN ('editor','viewer')),
	CONSTRAINT "journey_invitation_status" CHECK("journey_invitations"."status" IN ('pending','accepted','declined','revoked','expired'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `journey_invitation_pending_unique` ON `journey_invitations` (`journey_id`,`target_customer_id`) WHERE "journey_invitations"."status"='pending';--> statement-breakpoint
CREATE INDEX `journey_invitation_received` ON `journey_invitations` (`target_customer_id`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `journey_invitation_sent` ON `journey_invitations` (`inviter_id`,`created_at`,`id`);--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_journey_companions` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`journey_id` text NOT NULL,
	`created_by` text NOT NULL,
	`name` text NOT NULL,
	`customer_id` text,
	`deleted_at` text,
	`target_customer_id` text,
	`status` text DEFAULT 'unlinked' NOT NULL,
	`expires_at` text,
	`accepted_at` text,
	FOREIGN KEY (`journey_id`) REFERENCES `journeys`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`target_customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "journey_companion_status" CHECK("__new_journey_companions"."status" IN ('unlinked','pending','accepted','declined','revoked','expired'))
);
--> statement-breakpoint
-- Copy only columns present in 0010; new consent fields use safe NULL/unlinked defaults.
INSERT INTO `__new_journey_companions`("id", "created_at", "updated_at", "version", "journey_id", "created_by", "name", "customer_id", "deleted_at") SELECT "id", "created_at", "updated_at", "version", "journey_id", "created_by", "name", "customer_id", "deleted_at" FROM `journey_companions`;--> statement-breakpoint
DROP TABLE `journey_companions`;--> statement-breakpoint
ALTER TABLE `__new_journey_companions` RENAME TO `journey_companions`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `journey_companion_received` ON `journey_companions` (`target_customer_id`,`status`);
