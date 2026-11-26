CREATE TABLE `business_deadlines` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`line` text NOT NULL,
	`business_id` text NOT NULL,
	`due_at` text NOT NULL,
	`reason` text NOT NULL,
	`created_by` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `business_payment_deadline` ON `business_deadlines` (`line`,`business_id`);--> statement-breakpoint
CREATE TABLE `ai_conversations` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`customer_id` text NOT NULL,
	`model_consent` integer DEFAULT 0 NOT NULL,
	`slots` text DEFAULT '{}' NOT NULL,
	`business_context` text DEFAULT '{}' NOT NULL,
	`handoff_task_id` text,
	`message_count` integer DEFAULT 0 NOT NULL,
	`expires_at` text NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`handoff_task_id`) REFERENCES `task_assignments`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "ai_conversation_consent" CHECK("ai_conversations"."model_consent" IN (0,1)),
	CONSTRAINT "ai_conversation_count" CHECK("ai_conversations"."message_count">=0)
);
--> statement-breakpoint
CREATE INDEX `ai_conversation_owner` ON `ai_conversations` (`customer_id`,`expires_at`);--> statement-breakpoint
CREATE TABLE `ai_dialogue_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`conversation_id` text NOT NULL,
	`role` text NOT NULL,
	`content` text NOT NULL,
	`mode` text NOT NULL,
	`sources` text DEFAULT '[]' NOT NULL,
	FOREIGN KEY (`conversation_id`) REFERENCES `ai_conversations`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "ai_dialogue_role" CHECK("ai_dialogue_messages"."role" IN ('user','assistant'))
);
--> statement-breakpoint
CREATE INDEX `ai_dialogue_conversation` ON `ai_dialogue_messages` (`conversation_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `media_bindings` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`media_id` text NOT NULL,
	`kind` text NOT NULL,
	`business_id` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`bound_by` text NOT NULL,
	`revoked_by` text,
	FOREIGN KEY (`media_id`) REFERENCES `private_media`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`bound_by`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`revoked_by`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "media_binding_kind" CHECK("media_bindings"."kind" IN ('tour_ticket','discovery','service_case','diy_ticket')),
	CONSTRAINT "media_binding_status" CHECK("media_bindings"."status" IN ('active','revoked'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `media_binding_business_unique` ON `media_bindings` (`media_id`,`kind`,`business_id`);--> statement-breakpoint
CREATE INDEX `media_binding_business` ON `media_bindings` (`kind`,`business_id`,`status`);