CREATE TABLE `payment_facts` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`kind` text NOT NULL,
	`provider_id` text NOT NULL,
	`intent_id` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`ledger_id` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `payment_facts_provider_id_unique` ON `payment_facts` (`provider_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `payment_fact_intent_unique` ON `payment_facts` (`kind`,`intent_id`);--> statement-breakpoint
CREATE TABLE `payment_intents` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`line` text NOT NULL,
	`business_id` text NOT NULL,
	`customer_id` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`currency` text DEFAULT 'CNY' NOT NULL,
	`app_id` text NOT NULL,
	`mch_id` text NOT NULL,
	`openid` text NOT NULL,
	`out_trade_no` text NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL,
	`prepay_id` text,
	`provider_transaction_id` text,
	`ledger_id` text,
	`last_error` text,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `payment_intents_out_trade_no_unique` ON `payment_intents` (`out_trade_no`);--> statement-breakpoint
CREATE UNIQUE INDEX `payment_intents_provider_transaction_id_unique` ON `payment_intents` (`provider_transaction_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `payment_business_unique` ON `payment_intents` (`line`,`business_id`);--> statement-breakpoint
CREATE TABLE `payment_operations` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL,
	`kind` text NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`available_at` text NOT NULL,
	`lease_until` text,
	`last_error` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `payment_operation_unique` ON `payment_operations` (`entity_type`,`entity_id`,`kind`);--> statement-breakpoint
CREATE INDEX `payment_jobs_due` ON `payment_operations` (`status`,`available_at`);--> statement-breakpoint
CREATE TABLE `payment_receipts` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`event_id` text NOT NULL,
	`digest` text NOT NULL,
	`entity_id` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `payment_receipts_event_id_unique` ON `payment_receipts` (`event_id`);--> statement-breakpoint
CREATE TABLE `payment_refund_intents` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`payment_intent_id` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`out_refund_no` text NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL,
	`provider_refund_id` text,
	`reason` text NOT NULL,
	`approved_by` text NOT NULL,
	`service_refund_id` text,
	`last_error` text,
	FOREIGN KEY (`payment_intent_id`) REFERENCES `payment_intents`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`approved_by`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`service_refund_id`) REFERENCES `service_refund_records`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `payment_refund_intents_out_refund_no_unique` ON `payment_refund_intents` (`out_refund_no`);--> statement-breakpoint
CREATE UNIQUE INDEX `payment_refund_intents_provider_refund_id_unique` ON `payment_refund_intents` (`provider_refund_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `payment_refund_intents_service_refund_id_unique` ON `payment_refund_intents` (`service_refund_id`);--> statement-breakpoint
CREATE TABLE `ops_attribution_events` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`referral_id` text NOT NULL,
	`event` text NOT NULL,
	`token_hash` text NOT NULL,
	FOREIGN KEY (`referral_id`) REFERENCES `ops_referrals`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ops_event_once` ON `ops_attribution_events` (`referral_id`,`event`,`token_hash`);--> statement-breakpoint
CREATE TABLE `ops_campaign_costs` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`channel_id` text NOT NULL,
	`campaign` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`spent_on` text NOT NULL,
	`evidence` text NOT NULL,
	FOREIGN KEY (`channel_id`) REFERENCES `ops_channels`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "ops_campaign_costs_amount_cents_check" CHECK("ops_campaign_costs"."amount_cents">=0)
);
--> statement-breakpoint
CREATE TABLE `ops_channels` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`name` text NOT NULL,
	`source` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ops_channel_source_unique` ON `ops_channels` (`source`);--> statement-breakpoint
CREATE TABLE `ops_conversions` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`referral_id` text NOT NULL,
	`line` text NOT NULL,
	`business_id` text NOT NULL,
	`evidence` text NOT NULL,
	`recorded_by` text NOT NULL,
	FOREIGN KEY (`referral_id`) REFERENCES `ops_referrals`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`recorded_by`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ops_conversions_business_unique` ON `ops_conversions` (`line`,`business_id`);--> statement-breakpoint
CREATE TABLE `ops_price_observations` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`supplier_id` text NOT NULL,
	`sku_id` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`observed_at` text NOT NULL,
	`evidence` text NOT NULL,
	`recorded_by` text NOT NULL,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`sku_id`) REFERENCES `service_skus`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`recorded_by`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "ops_price_observations_amount_cents_check" CHECK("ops_price_observations"."amount_cents">=0)
);
--> statement-breakpoint
CREATE TABLE `ops_referrals` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`channel_id` text NOT NULL,
	`campaign` text NOT NULL,
	`target_path` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	FOREIGN KEY (`channel_id`) REFERENCES `ops_channels`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `ops_supplier_observations` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`supplier_id` text NOT NULL,
	`kind` text NOT NULL,
	`note` text NOT NULL,
	`evidence` text NOT NULL,
	`status` text DEFAULT 'observing' NOT NULL,
	`reviewed_by` text,
	`conclusion` text,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`reviewed_by`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `tour_aftercare_tickets` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`order_id` text NOT NULL,
	`customer_id` text NOT NULL,
	`owner_id` text NOT NULL,
	`category` text NOT NULL,
	`description` text NOT NULL,
	`status` text DEFAULT 'new' NOT NULL,
	`responsibility` text DEFAULT 'unverified' NOT NULL,
	`result` text,
	`due_at` text NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `tour_orders`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`owner_id`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `tour_cancellation_policies` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`name` text NOT NULL,
	`public_text` text NOT NULL,
	`rule` text NOT NULL,
	`evidence` text NOT NULL,
	`reviewed_by` text NOT NULL,
	`expires_at` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	FOREIGN KEY (`reviewed_by`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `tour_cancellation_quotes` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`order_id` text NOT NULL,
	`kind` text NOT NULL,
	`status` text DEFAULT 'proposed' NOT NULL,
	`refund_cents` integer NOT NULL,
	`agency_cents` integer NOT NULL,
	`platform_cents` integer NOT NULL,
	`policy_snapshot` text NOT NULL,
	`evidence` text NOT NULL,
	`reason` text NOT NULL,
	`approved_by` text,
	`approved_at` text,
	FOREIGN KEY (`order_id`) REFERENCES `tour_orders`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`approved_by`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "tour_cancellation_quotes_refund_cents_check" CHECK("tour_cancellation_quotes"."refund_cents">=0),
	CONSTRAINT "tour_cancellation_quotes_agency_cents_check" CHECK("tour_cancellation_quotes"."agency_cents">=0),
	CONSTRAINT "tour_cancellation_quotes_platform_cents_check" CHECK("tour_cancellation_quotes"."platform_cents">=0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tour_quote_one_active` ON `tour_cancellation_quotes` (`order_id`) WHERE "tour_cancellation_quotes"."status" IN ('proposed','approved');--> statement-breakpoint
CREATE TABLE `tour_reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`order_id` text NOT NULL,
	`customer_id` text NOT NULL,
	`rating` integer NOT NULL,
	`comment` text NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `tour_orders`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "tour_reviews_rating_check" CHECK("tour_reviews"."rating" BETWEEN 1 AND 5)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tour_reviews_order_id_unique` ON `tour_reviews` (`order_id`);--> statement-breakpoint
CREATE TABLE `tour_settlements` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`order_id` text NOT NULL,
	`quote_id` text NOT NULL,
	`kind` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`provider_reference` text NOT NULL,
	`evidence` text NOT NULL,
	`reason` text NOT NULL,
	`recorded_by` text NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `tour_orders`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`quote_id`) REFERENCES `tour_cancellation_quotes`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`recorded_by`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "tour_settlements_amount_cents_check" CHECK("tour_settlements"."amount_cents">0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tour_settlements_provider_reference_unique` ON `tour_settlements` (`provider_reference`);--> statement-breakpoint
CREATE TABLE `tour_ticket_evidence` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`ticket_id` text NOT NULL,
	`actor_id` text NOT NULL,
	`note` text NOT NULL,
	`evidence` text NOT NULL,
	`from_status` text,
	`to_status` text,
	FOREIGN KEY (`ticket_id`) REFERENCES `tour_aftercare_tickets`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `media_chunks` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`media_id` text NOT NULL,
	`chunk_index` integer NOT NULL,
	`size` integer NOT NULL,
	`sha256` text NOT NULL,
	`storage_key` text NOT NULL,
	FOREIGN KEY (`media_id`) REFERENCES `private_media`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `media_chunk_position` ON `media_chunks` (`media_id`,`chunk_index`);--> statement-breakpoint
CREATE TABLE `private_media` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`customer_id` text NOT NULL,
	`name` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`sha256` text NOT NULL,
	`status` text NOT NULL,
	`expires_at` text NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `reminder_rules` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`trigger` text NOT NULL,
	`hours_before` integer NOT NULL,
	`channels` text NOT NULL,
	`conditions` text NOT NULL,
	`active` integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `rule_deliveries` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`rule_id` text NOT NULL,
	`business_key` text NOT NULL,
	`customer_id` text NOT NULL,
	`channel` text NOT NULL,
	`status` text NOT NULL,
	`due_at` text NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`next_attempt_at` text NOT NULL,
	`provider_id` text,
	`last_error` text,
	`lease_until` text,
	FOREIGN KEY (`rule_id`) REFERENCES `reminder_rules`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `rule_delivery_event` ON `rule_deliveries` (`rule_id`,`business_key`,`channel`);