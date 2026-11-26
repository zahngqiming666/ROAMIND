CREATE TABLE `availability_registrations` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`supplier_id` text NOT NULL,
	`date` text NOT NULL,
	`status` text NOT NULL,
	`registered_by` text NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`registered_by`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `availability_registrations_unique` ON `availability_registrations` (`supplier_id`,`date`);--> statement-breakpoint
CREATE INDEX `availability_registrations_status` ON `availability_registrations` (`status`);--> statement-breakpoint
CREATE INDEX `availability_registrations_supplier` ON `availability_registrations` (`supplier_id`);--> statement-breakpoint
CREATE TABLE `cancellation_policies` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`name` text NOT NULL,
	`service_types` text DEFAULT '{}' NOT NULL,
	`rule` text DEFAULT '{}' NOT NULL,
	`public_text` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`reviewed_by` text,
	`reviewed_at` text,
	`expires_at` text,
	FOREIGN KEY (`reviewed_by`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `cancellation_policies_status` ON `cancellation_policies` (`status`);--> statement-breakpoint
CREATE TABLE `dispatch_candidates` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`demand_id` text NOT NULL,
	`supplier_id` text NOT NULL,
	`sku_id` text NOT NULL,
	`availability_id` text NOT NULL,
	`generation` integer NOT NULL,
	`rank` integer NOT NULL,
	`score` integer NOT NULL,
	`match_reasons` text DEFAULT '{}' NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL,
	`task_id` text,
	`invited_at` text,
	`notification_success_at` text,
	`response_due_at` text,
	`responded_at` text,
	`proposal` text DEFAULT '{}' NOT NULL,
	`release_reason` text,
	`reserved_people` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`demand_id`) REFERENCES `service_demands`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`sku_id`) REFERENCES `service_skus`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`availability_id`) REFERENCES `service_availability`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`task_id`) REFERENCES `supplier_tasks`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `dispatch_candidates_unique` ON `dispatch_candidates` (`demand_id`,`supplier_id`,`generation`);--> statement-breakpoint
CREATE INDEX `dispatch_candidates_status` ON `dispatch_candidates` (`status`);--> statement-breakpoint
CREATE INDEX `dispatch_candidates_supplier` ON `dispatch_candidates` (`supplier_id`);--> statement-breakpoint
CREATE TABLE `service_availability` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`registration_id` text NOT NULL,
	`supplier_id` text NOT NULL,
	`date` text NOT NULL,
	`time_start` text NOT NULL,
	`time_end` text NOT NULL,
	`service_types` text DEFAULT '{}' NOT NULL,
	`areas` text DEFAULT '{}' NOT NULL,
	`capacity` integer NOT NULL,
	`reserved` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'available' NOT NULL,
	FOREIGN KEY (`registration_id`) REFERENCES `availability_registrations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `service_availability_status` ON `service_availability` (`status`);--> statement-breakpoint
CREATE INDEX `service_availability_supplier` ON `service_availability` (`supplier_id`);--> statement-breakpoint
CREATE TABLE `service_bookings` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`demand_id` text NOT NULL,
	`customer_id` text NOT NULL,
	`candidate_id` text NOT NULL,
	`supplier_id` text NOT NULL,
	`sku_id` text NOT NULL,
	`owner_id` text NOT NULL,
	`worker_id` text,
	`status` text DEFAULT 'confirmed' NOT NULL,
	`starts_at` text NOT NULL,
	`ends_at` text NOT NULL,
	`people` integer NOT NULL,
	`total_cents` integer NOT NULL,
	`payment_mode` text NOT NULL,
	`policy_id` text,
	`policy_snapshot` text DEFAULT '{}' NOT NULL,
	`terms` text NOT NULL,
	`verification_evidence` text NOT NULL,
	`customer_confirmation_evidence` text NOT NULL,
	`verification_code` text NOT NULL,
	`contact_released` integer DEFAULT 0 NOT NULL,
	`started_at` text,
	`completed_at` text,
	`cancelled_at` text,
	`capacity_released` integer DEFAULT 0 NOT NULL,
	`notes` text DEFAULT '{}' NOT NULL,
	FOREIGN KEY (`demand_id`) REFERENCES `service_demands`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`candidate_id`) REFERENCES `dispatch_candidates`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`sku_id`) REFERENCES `service_skus`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`owner_id`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`worker_id`) REFERENCES `supplier_workers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`policy_id`) REFERENCES `cancellation_policies`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `service_bookings_unique` ON `service_bookings` (`demand_id`);--> statement-breakpoint
CREATE INDEX `service_bookings_status` ON `service_bookings` (`status`);--> statement-breakpoint
CREATE INDEX `service_bookings_customer` ON `service_bookings` (`customer_id`);--> statement-breakpoint
CREATE INDEX `service_bookings_supplier` ON `service_bookings` (`supplier_id`);--> statement-breakpoint
CREATE TABLE `service_bundle_items` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`bundle_id` text NOT NULL,
	`booking_id` text NOT NULL,
	`sequence` integer NOT NULL,
	FOREIGN KEY (`bundle_id`) REFERENCES `service_bundles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`booking_id`) REFERENCES `service_bookings`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `service_bundle_items_unique` ON `service_bundle_items` (`bundle_id`,`booking_id`);--> statement-breakpoint
CREATE TABLE `service_bundles` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`customer_id` text NOT NULL,
	`owner_id` text NOT NULL,
	`title` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`handoff_minutes` integer NOT NULL,
	`evidence` text NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`owner_id`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `service_bundles_status` ON `service_bundles` (`status`);--> statement-breakpoint
CREATE INDEX `service_bundles_customer` ON `service_bundles` (`customer_id`);--> statement-breakpoint
CREATE TABLE `service_cases` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`booking_id` text NOT NULL,
	`reported_by` text NOT NULL,
	`kind` text NOT NULL,
	`status` text DEFAULT 'reported' NOT NULL,
	`responsibility` text DEFAULT 'unverified' NOT NULL,
	`description` text NOT NULL,
	`evidence` text DEFAULT '{}' NOT NULL,
	`conclusion` text,
	`reviewed_by` text,
	`reviewed_at` text,
	FOREIGN KEY (`booking_id`) REFERENCES `service_bookings`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`reported_by`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`reviewed_by`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `service_cases_status` ON `service_cases` (`status`);--> statement-breakpoint
CREATE TABLE `service_compensation_gifts` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`booking_id` text NOT NULL,
	`case_id` text NOT NULL,
	`name` text DEFAULT '游心山珍' NOT NULL,
	`status` text DEFAULT 'promised' NOT NULL,
	`cost_cents` integer,
	`fulfillment_evidence` text,
	`fulfilled_at` text,
	FOREIGN KEY (`booking_id`) REFERENCES `service_bookings`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`case_id`) REFERENCES `service_cases`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `service_compensation_gifts_unique` ON `service_compensation_gifts` (`case_id`);--> statement-breakpoint
CREATE INDEX `service_compensation_gifts_status` ON `service_compensation_gifts` (`status`);--> statement-breakpoint
CREATE TABLE `service_demand_events` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`demand_id` text NOT NULL,
	`booking_id` text,
	`actor_id` text NOT NULL,
	`action` text NOT NULL,
	`from_status` text,
	`to_status` text NOT NULL,
	`reason` text NOT NULL,
	`details` text DEFAULT '{}' NOT NULL,
	FOREIGN KEY (`demand_id`) REFERENCES `service_demands`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`booking_id`) REFERENCES `service_bookings`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `service_demands` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`customer_id` text NOT NULL,
	`trip_context_id` text,
	`owner_id` text,
	`service_type` text NOT NULL,
	`destination` text,
	`service_date` text,
	`date_end` text,
	`time_start` text,
	`time_end` text,
	`place_type` text NOT NULL,
	`place` text,
	`people` integer DEFAULT 1 NOT NULL,
	`description` text NOT NULL,
	`budget_cents` integer,
	`contact_phone` text,
	`contact_consent` integer DEFAULT 0 NOT NULL,
	`details` text DEFAULT '{}' NOT NULL,
	`preferred_sku_id` text,
	`urgency` text DEFAULT 'normal' NOT NULL,
	`status` text DEFAULT 'submitted' NOT NULL,
	`generation` integer DEFAULT 1 NOT NULL,
	`active_candidate_id` text,
	`first_dispatched_at` text,
	`response_due_at` text,
	`accepted_at` text,
	`verification_due_at` text,
	`overdue_at` text,
	`policy_snapshot` text DEFAULT '{}' NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`trip_context_id`) REFERENCES `trip_contexts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`owner_id`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`preferred_sku_id`) REFERENCES `service_skus`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `service_demands_status` ON `service_demands` (`status`);--> statement-breakpoint
CREATE INDEX `service_demands_customer` ON `service_demands` (`customer_id`);--> statement-breakpoint
CREATE TABLE `service_follow_ups` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`demand_id` text NOT NULL,
	`task_id` text,
	`owner_id` text,
	`assignee_id` text,
	`kind` text NOT NULL,
	`cycle` integer DEFAULT 1 NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`due_at` text NOT NULL,
	`started_at` text,
	`outcome` text,
	`note` text,
	`next_action` text,
	`completed_at` text,
	FOREIGN KEY (`demand_id`) REFERENCES `service_demands`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`task_id`) REFERENCES `supplier_tasks`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`owner_id`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`assignee_id`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `service_follow_ups_unique` ON `service_follow_ups` (`demand_id`,`kind`,`cycle`);--> statement-breakpoint
CREATE INDEX `service_follow_ups_status` ON `service_follow_ups` (`status`);--> statement-breakpoint
CREATE TABLE `service_payments` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`booking_id` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`provider_reference` text NOT NULL,
	`evidence` text NOT NULL,
	`recorded_by` text NOT NULL,
	FOREIGN KEY (`booking_id`) REFERENCES `service_bookings`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`recorded_by`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `service_payments_unique` ON `service_payments` (`provider_reference`);--> statement-breakpoint
CREATE TABLE `service_refund_records` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`booking_id` text NOT NULL,
	`case_id` text,
	`amount_cents` integer NOT NULL,
	`basis_cents` integer NOT NULL,
	`fee_cents` integer DEFAULT 0 NOT NULL,
	`reason` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`provider_reference` text,
	`evidence` text,
	`recorded_by` text,
	FOREIGN KEY (`booking_id`) REFERENCES `service_bookings`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`recorded_by`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `service_refund_records_unique` ON `service_refund_records` (`provider_reference`);--> statement-breakpoint
CREATE INDEX `service_refund_records_status` ON `service_refund_records` (`status`);--> statement-breakpoint
CREATE TABLE `supplier_member_roles` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`member_id` text NOT NULL,
	`role` text NOT NULL,
	FOREIGN KEY (`member_id`) REFERENCES `supplier_members`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `supplier_member_roles_unique` ON `supplier_member_roles` (`member_id`);--> statement-breakpoint
CREATE TABLE `supplier_service_profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`supplier_id` text NOT NULL,
	`mode` text NOT NULL,
	`service_types` text DEFAULT '{}' NOT NULL,
	`areas` text DEFAULT '{}' NOT NULL,
	`min_notice_minutes` integer DEFAULT 60 NOT NULL,
	`exclusive` integer DEFAULT 1 NOT NULL,
	`auto_confirm_verified` integer DEFAULT 0 NOT NULL,
	`business_hours` text DEFAULT '{}' NOT NULL,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `supplier_service_profiles_unique` ON `supplier_service_profiles` (`supplier_id`);--> statement-breakpoint
CREATE INDEX `supplier_service_profiles_supplier` ON `supplier_service_profiles` (`supplier_id`);--> statement-breakpoint
CREATE TABLE `supplier_workers` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`supplier_id` text NOT NULL,
	`name` text NOT NULL,
	`service_types` text DEFAULT '{}' NOT NULL,
	`active` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `supplier_workers_supplier` ON `supplier_workers` (`supplier_id`);--> statement-breakpoint
CREATE TABLE `trip_contexts` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`customer_id` text NOT NULL,
	`destination` text,
	`start_date` text,
	`end_date` text,
	`itinerary` text DEFAULT '{}' NOT NULL,
	`accommodation` text DEFAULT '{}' NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `trip_contexts_customer` ON `trip_contexts` (`customer_id`);
--> statement-breakpoint
CREATE INDEX service_demands_sla ON service_demands(status,response_due_at,verification_due_at);
--> statement-breakpoint
CREATE INDEX service_availability_date ON service_availability(supplier_id,date,status);
--> statement-breakpoint
CREATE TRIGGER service_slot_capacity_insert BEFORE INSERT ON service_availability WHEN NEW.capacity<1 OR NEW.reserved<0 OR NEW.reserved>NEW.capacity BEGIN SELECT RAISE(ABORT,'invalid_service_capacity'); END;
--> statement-breakpoint
CREATE TRIGGER service_slot_capacity_update BEFORE UPDATE ON service_availability WHEN NEW.capacity<1 OR NEW.reserved<0 OR NEW.reserved>NEW.capacity BEGIN SELECT RAISE(ABORT,'invalid_service_capacity'); END;
