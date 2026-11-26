CREATE TABLE `call_follow_ups` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`task_id` text NOT NULL,
	`owner_id` text NOT NULL,
	`assignee_id` text,
	`kind` text NOT NULL,
	`due_at` text NOT NULL,
	`started_at` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`outcome` text,
	`next_action` text,
	`note` text,
	FOREIGN KEY (`task_id`) REFERENCES `supplier_tasks`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`owner_id`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`assignee_id`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `call_task_kind_unique` ON `call_follow_ups` (`task_id`,`kind`);--> statement-breakpoint
CREATE TABLE `distribution_agreements` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`agency_id` text NOT NULL,
	`mode` text NOT NULL,
	`evidence` text NOT NULL,
	`valid_from` text NOT NULL,
	`valid_until` text NOT NULL,
	`channels` text DEFAULT '{}' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	FOREIGN KEY (`agency_id`) REFERENCES `travel_agencies`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `media_assets` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`url` text NOT NULL,
	`kind` text NOT NULL,
	`author` text NOT NULL,
	`license` text NOT NULL,
	`evidence` text NOT NULL,
	`valid_until` text NOT NULL,
	`status` text DEFAULT 'verified' NOT NULL
);
--> statement-breakpoint
CREATE TABLE `notification_deliveries` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`task_id` text NOT NULL,
	`stage` text NOT NULL,
	`channel` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`next_attempt_at` text NOT NULL,
	`lease_until` text,
	`provider_id` text,
	`failure_reason` text,
	`delivered_at` text,
	FOREIGN KEY (`task_id`) REFERENCES `supplier_tasks`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `delivery_stage_unique` ON `notification_deliveries` (`task_id`,`stage`,`channel`);--> statement-breakpoint
CREATE INDEX `delivery_pending` ON `notification_deliveries` (`status`,`next_attempt_at`);--> statement-breakpoint
CREATE TABLE `sla_policies` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`name` text NOT NULL,
	`rule` text DEFAULT '{}' NOT NULL,
	`active` integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `supplier_members` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`supplier_id` text NOT NULL,
	`customer_id` text NOT NULL,
	`active` integer DEFAULT 1 NOT NULL,
	`expires_at` text NOT NULL,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `supplier_member_unique` ON `supplier_members` (`supplier_id`,`customer_id`);--> statement-breakpoint
CREATE TABLE `supplier_task_events` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`task_id` text NOT NULL,
	`actor_id` text NOT NULL,
	`source` text NOT NULL,
	`action` text NOT NULL,
	`from_status` text NOT NULL,
	`to_status` text NOT NULL,
	`note` text NOT NULL,
	`details` text DEFAULT '{}' NOT NULL,
	FOREIGN KEY (`task_id`) REFERENCES `supplier_tasks`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `supplier_tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`supplier_id` text NOT NULL,
	`owner_id` text NOT NULL,
	`policy_id` text,
	`reference_type` text NOT NULL,
	`reference_id` text NOT NULL,
	`type` text NOT NULL,
	`title` text NOT NULL,
	`destination` text NOT NULL,
	`travel_date` text NOT NULL,
	`urgency` text DEFAULT 'normal' NOT NULL,
	`status` text DEFAULT 'awaiting_response' NOT NULL,
	`dispatched_at` text NOT NULL,
	`response_due_at` text NOT NULL,
	`final_due_at` text NOT NULL,
	`received_at` text,
	`first_response_at` text,
	`response_source` text,
	`confirmed_at` text,
	`response_overdue_at` text,
	`final_overdue_at` text,
	`access_expires_at` text NOT NULL,
	`policy_snapshot` text DEFAULT '{}' NOT NULL,
	`details` text DEFAULT '{}' NOT NULL,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`owner_id`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`policy_id`) REFERENCES `sla_policies`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `supplier_task_due` ON `supplier_tasks` (`status`,`response_due_at`);--> statement-breakpoint
CREATE INDEX `supplier_task_owner` ON `supplier_tasks` (`owner_id`);--> statement-breakpoint
CREATE TABLE `tour_bookings` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`customer_id` text NOT NULL,
	`departure_id` text NOT NULL,
	`owner_id` text NOT NULL,
	`people` integer NOT NULL,
	`status` text DEFAULT 'submitted' NOT NULL,
	`product_revision` integer NOT NULL,
	`departure_version` integer NOT NULL,
	`confirmed_total_cents` integer,
	`confirmation_expires_at` text,
	`evidence` text,
	`details` text DEFAULT '{}' NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`departure_id`) REFERENCES `tour_departures`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`owner_id`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `tour_booking_customer` ON `tour_bookings` (`customer_id`);--> statement-breakpoint
CREATE TABLE `tour_change_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`product_id` text NOT NULL,
	`departure_id` text,
	`actor_id` text NOT NULL,
	`reason` text NOT NULL,
	`before_data` text DEFAULT '{}' NOT NULL,
	`after_data` text DEFAULT '{}' NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `tour_products`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`departure_id`) REFERENCES `tour_departures`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `tour_departures` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`product_id` text NOT NULL,
	`start_date` text NOT NULL,
	`end_date` text NOT NULL,
	`price_cents` integer,
	`price_valid_until` text,
	`min_people` integer DEFAULT 1 NOT NULL,
	`conditions` text NOT NULL,
	`meeting_point` text NOT NULL,
	`status` text DEFAULT 'unverified' NOT NULL,
	`evidence` text,
	`verified_at` text,
	FOREIGN KEY (`product_id`) REFERENCES `tour_products`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `tour_departure_dates` ON `tour_departures` (`product_id`,`start_date`,`status`);--> statement-breakpoint
CREATE TABLE `tour_finance` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`order_id` text NOT NULL,
	`kind` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`provider_reference` text NOT NULL,
	`evidence` text NOT NULL,
	`reason` text NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `tour_orders`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tour_finance_provider_reference_unique` ON `tour_finance` (`provider_reference`);--> statement-breakpoint
CREATE TABLE `tour_itinerary_days` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`product_id` text NOT NULL,
	`day_number` integer NOT NULL,
	`title` text NOT NULL,
	`transport` text NOT NULL,
	`accommodation` text NOT NULL,
	`meals` text NOT NULL,
	`source` text NOT NULL,
	`stops` text DEFAULT '{}' NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `tour_products`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tour_day_unique` ON `tour_itinerary_days` (`product_id`,`day_number`);--> statement-breakpoint
CREATE TABLE `tour_orders` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`booking_id` text NOT NULL,
	`customer_id` text NOT NULL,
	`departure_id` text NOT NULL,
	`owner_id` text NOT NULL,
	`status` text DEFAULT 'awaiting_contract' NOT NULL,
	`total_cents` integer NOT NULL,
	`contract_text` text NOT NULL,
	`contract_evidence` text,
	`contract_accepted_at` text,
	`snapshot` text DEFAULT '{}' NOT NULL,
	FOREIGN KEY (`booking_id`) REFERENCES `tour_bookings`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`departure_id`) REFERENCES `tour_departures`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`owner_id`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tour_orders_booking_id_unique` ON `tour_orders` (`booking_id`);--> statement-breakpoint
CREATE INDEX `tour_order_customer` ON `tour_orders` (`customer_id`);--> statement-breakpoint
CREATE TABLE `tour_posters` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`product_id` text NOT NULL,
	`departure_id` text NOT NULL,
	`product_revision` integer NOT NULL,
	`departure_version` integer NOT NULL,
	`channel` text NOT NULL,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`target_url` text NOT NULL,
	`snapshot` text DEFAULT '{}' NOT NULL,
	`status` text DEFAULT 'current' NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `tour_products`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`departure_id`) REFERENCES `tour_departures`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `tour_products` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`agency_id` text NOT NULL,
	`agreement_id` text NOT NULL,
	`cover_asset_id` text NOT NULL,
	`title` text NOT NULL,
	`destination` text NOT NULL,
	`days` integer NOT NULL,
	`nights` integer NOT NULL,
	`description` text NOT NULL,
	`highlights` text DEFAULT '{}' NOT NULL,
	`includes` text NOT NULL,
	`excludes` text NOT NULL,
	`cancellation_policy` text NOT NULL,
	`contract_template` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`published_at` text,
	FOREIGN KEY (`agency_id`) REFERENCES `travel_agencies`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`agreement_id`) REFERENCES `distribution_agreements`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`cover_asset_id`) REFERENCES `media_assets`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `tours_public` ON `tour_products` (`status`,`destination`);--> statement-breakpoint
CREATE TABLE `travel_agencies` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`supplier_id` text NOT NULL,
	`license_number` text NOT NULL,
	`license_evidence` text NOT NULL,
	`contract_entity` text NOT NULL,
	`payment_entity` text NOT NULL,
	`refund_entity` text NOT NULL,
	`responsibility` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`verified_until` text,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `travel_agencies_supplier_id_unique` ON `travel_agencies` (`supplier_id`);