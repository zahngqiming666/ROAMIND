CREATE TABLE `service_booking_reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`booking_id` text NOT NULL,
	`customer_id` text NOT NULL,
	`supplier_id` text NOT NULL,
	`ratings` text DEFAULT '{}' NOT NULL,
	`comment` text NOT NULL,
	FOREIGN KEY (`booking_id`) REFERENCES `service_bookings`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `service_booking_reviews_booking_id_unique` ON `service_booking_reviews` (`booking_id`);