CREATE TABLE `admin_sessions` (
	`id` char(36) NOT NULL,
	`user_id` char(36) NOT NULL,
	`hash` char(64) NOT NULL,
	`expires_at` timestamp NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `admin_sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `admin_sessions_hash_unique` UNIQUE(`hash`)
);
--> statement-breakpoint
CREATE TABLE `admin_users` (
	`id` char(36) NOT NULL,
	`email` varchar(191) NOT NULL,
	`password_hash` varchar(191) NOT NULL,
	`active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `admin_users_id` PRIMARY KEY(`id`),
	CONSTRAINT `admin_users_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `audit_logs` (
	`id` char(36) NOT NULL,
	`admin_id` char(36),
	`order_id` char(36),
	`action` varchar(191) NOT NULL,
	`data` json,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `audit_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `bookings` (
	`id` char(36) NOT NULL,
	`name` varchar(191) NOT NULL,
	`email` varchar(191) NOT NULL,
	`start_at` timestamp NOT NULL,
	`end_at` timestamp NOT NULL,
	`google_event_id` varchar(191) NOT NULL,
	`status` varchar(191) NOT NULL DEFAULT 'confirmed',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `bookings_id` PRIMARY KEY(`id`),
	CONSTRAINT `bookings_google_event_id_unique` UNIQUE(`google_event_id`),
	CONSTRAINT `booking_start_at_unique` UNIQUE(`start_at`),
	CONSTRAINT `booking_end_after_start` CHECK(`bookings`.`end_at` > `bookings`.`start_at`)
);
--> statement-breakpoint
CREATE TABLE `customers` (
	`id` char(36) NOT NULL,
	`email` varchar(191) NOT NULL,
	`name` varchar(191) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `customers_id` PRIMARY KEY(`id`),
	CONSTRAINT `customers_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `download_tokens` (
	`id` char(36) NOT NULL,
	`entitlement_id` char(36) NOT NULL,
	`hash` char(64) NOT NULL,
	`expires_at` timestamp NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `download_tokens_id` PRIMARY KEY(`id`),
	CONSTRAINT `download_tokens_hash_unique` UNIQUE(`hash`)
);
--> statement-breakpoint
CREATE TABLE `email_outbox` (
	`id` char(36) NOT NULL,
	`key` varchar(191) NOT NULL,
	`recipient` varchar(191) NOT NULL,
	`subject` varchar(191) NOT NULL,
	`html` text NOT NULL,
	`attempts` int NOT NULL DEFAULT 0,
	`next_attempt` timestamp NOT NULL DEFAULT (now()),
	`sent_at` timestamp,
	`last_error` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `email_outbox_id` PRIMARY KEY(`id`),
	CONSTRAINT `email_outbox_key_unique` UNIQUE(`key`)
);
--> statement-breakpoint
CREATE TABLE `digital_entitlements` (
	`id` char(36) NOT NULL,
	`order_id` char(36) NOT NULL,
	`item_id` char(36) NOT NULL,
	`asset_key` varchar(191) NOT NULL,
	`active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `digital_entitlements_id` PRIMARY KEY(`id`),
	CONSTRAINT `digital_entitlements_item_id_unique` UNIQUE(`item_id`)
);
--> statement-breakpoint
CREATE TABLE `inventory` (
	`product_id` varchar(191) NOT NULL,
	`available` int NOT NULL,
	`updated_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `inventory_product_id` PRIMARY KEY(`product_id`),
	CONSTRAINT `inventory_nonnegative` CHECK(`inventory`.`available` >= 0)
);
--> statement-breakpoint
CREATE TABLE `inventory_movements` (
	`id` char(36) NOT NULL,
	`product_id` varchar(191) NOT NULL,
	`order_id` char(36),
	`quantity` int NOT NULL,
	`kind` varchar(191) NOT NULL,
	`key` varchar(191) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `inventory_movements_id` PRIMARY KEY(`id`),
	CONSTRAINT `inventory_movements_key_unique` UNIQUE(`key`)
);
--> statement-breakpoint
CREATE TABLE `newsletter_subscribers` (
	`id` char(36) NOT NULL,
	`email` varchar(191) NOT NULL,
	`name` varchar(191) NOT NULL,
	`status` varchar(191) NOT NULL DEFAULT 'pending',
	`confirm_hash` char(64) NOT NULL,
	`unsubscribe_hash` char(64) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `newsletter_subscribers_id` PRIMARY KEY(`id`),
	CONSTRAINT `newsletter_subscribers_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `order_items` (
	`id` char(36) NOT NULL,
	`order_id` char(36) NOT NULL,
	`product_id` varchar(191) NOT NULL,
	`sku` varchar(191) NOT NULL,
	`name` varchar(191) NOT NULL,
	`type` varchar(191) NOT NULL,
	`quantity` int NOT NULL,
	`unit_price` int NOT NULL,
	`tax_rate` int NOT NULL,
	`asset_key` varchar(191),
	CONSTRAINT `order_items_id` PRIMARY KEY(`id`),
	CONSTRAINT `order_product_unique` UNIQUE(`order_id`,`product_id`),
	CONSTRAINT `item_quantity_positive` CHECK(`order_items`.`quantity` > 0)
);
--> statement-breakpoint
CREATE TABLE `orders` (
	`id` char(36) NOT NULL,
	`customer_id` char(36) NOT NULL,
	`email` varchar(191) NOT NULL,
	`name` varchar(191) NOT NULL,
	`phone` varchar(191),
	`status` varchar(191) NOT NULL DEFAULT 'pending',
	`total` int NOT NULL,
	`shipping` int NOT NULL,
	`currency` varchar(3) NOT NULL DEFAULT 'PLN',
	`shipping_method` varchar(191),
	`address` json,
	`invoice` json,
	`consents` json NOT NULL,
	`access_hash` char(64) NOT NULL,
	`idempotency_key` char(36) NOT NULL,
	`request_hash` char(64) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`paid_at` timestamp,
	`updated_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `orders_id` PRIMARY KEY(`id`),
	CONSTRAINT `orders_idempotency_key_unique` UNIQUE(`idempotency_key`),
	CONSTRAINT `order_total_positive` CHECK(`orders`.`total` > 0)
);
--> statement-breakpoint
CREATE TABLE `payment_events` (
	`id` char(36) NOT NULL,
	`order_id` char(36),
	`event_key` varchar(191) NOT NULL,
	`kind` varchar(191) NOT NULL,
	`data` json,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `payment_events_id` PRIMARY KEY(`id`),
	CONSTRAINT `payment_events_event_key_unique` UNIQUE(`event_key`)
);
--> statement-breakpoint
CREATE TABLE `payments` (
	`id` char(36) NOT NULL,
	`order_id` char(36) NOT NULL,
	`session_id` varchar(191) NOT NULL,
	`p24_order_id` varchar(191),
	`token` varchar(191),
	`status` varchar(191) NOT NULL DEFAULT 'registering',
	`last_error` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `payments_id` PRIMARY KEY(`id`),
	CONSTRAINT `payments_order_id_unique` UNIQUE(`order_id`),
	CONSTRAINT `payments_session_id_unique` UNIQUE(`session_id`),
	CONSTRAINT `payments_p24_order_id_unique` UNIQUE(`p24_order_id`)
);
--> statement-breakpoint
CREATE TABLE `rate_limits` (
	`key` char(64) NOT NULL,
	`count` int NOT NULL,
	`reset_at` timestamp NOT NULL,
	CONSTRAINT `rate_limits_key` PRIMARY KEY(`key`)
);
--> statement-breakpoint
CREATE TABLE `shipments` (
	`id` char(36) NOT NULL,
	`order_id` char(36) NOT NULL,
	`status` varchar(191) NOT NULL DEFAULT 'preparing',
	`tracking` varchar(191),
	`updated_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `shipments_id` PRIMARY KEY(`id`),
	CONSTRAINT `shipments_order_id_unique` UNIQUE(`order_id`)
);
--> statement-breakpoint
ALTER TABLE `admin_sessions` ADD CONSTRAINT `admin_sessions_user_id_admin_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `admin_users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_admin_id_admin_users_id_fk` FOREIGN KEY (`admin_id`) REFERENCES `admin_users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `download_tokens` ADD CONSTRAINT `download_tokens_entitlement_id_digital_entitlements_id_fk` FOREIGN KEY (`entitlement_id`) REFERENCES `digital_entitlements`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `digital_entitlements` ADD CONSTRAINT `digital_entitlements_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `digital_entitlements` ADD CONSTRAINT `digital_entitlements_item_id_order_items_id_fk` FOREIGN KEY (`item_id`) REFERENCES `order_items`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_movements` ADD CONSTRAINT `inventory_movements_product_id_inventory_product_id_fk` FOREIGN KEY (`product_id`) REFERENCES `inventory`(`product_id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_movements` ADD CONSTRAINT `inventory_movements_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_customer_id_customers_id_fk` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `payment_events` ADD CONSTRAINT `payment_events_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `payments` ADD CONSTRAINT `payments_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shipments` ADD CONSTRAINT `shipments_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE no action ON UPDATE no action;