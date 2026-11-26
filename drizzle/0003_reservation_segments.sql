CREATE TABLE `service_reservation_segments` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`candidate_id` text NOT NULL,
	`availability_id` text NOT NULL,
	`people` integer NOT NULL,
	FOREIGN KEY (`candidate_id`) REFERENCES `dispatch_candidates`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`availability_id`) REFERENCES `service_availability`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `service_reservation_segment_unique` ON `service_reservation_segments` (`candidate_id`,`availability_id`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `dispatch_one_active_per_demand` ON `dispatch_candidates` (`demand_id`) WHERE "dispatch_candidates"."status" IN ('invited','accepted');