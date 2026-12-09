CREATE TABLE `booking_payment_locks` (
	`id` varchar(191) NOT NULL,
	CONSTRAINT `booking_payment_locks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `booking_payments` (
	`id` char(36) NOT NULL,
	`access_hash` char(64) NOT NULL,
	`request_hash` char(64) NOT NULL,
	`reference` varchar(191) NOT NULL,
	`name` varchar(191) NOT NULL,
	`email` varchar(254) NOT NULL,
	`service` varchar(191) NOT NULL,
	`label` text NOT NULL,
	`total` int NOT NULL,
	`date` varchar(10) NOT NULL,
	`time` varchar(5) NOT NULL,
	`time_zone` varchar(191) NOT NULL,
	`start_at` timestamp NOT NULL,
	`end_at` timestamp NOT NULL,
	`buffer_minutes` int NOT NULL,
	`expires_at` timestamp NOT NULL,
	`status` varchar(191) NOT NULL,
	`payment_title` varchar(191),
	`payment_url` text,
	`consents` json NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `booking_payments_id` PRIMARY KEY(`id`),
	CONSTRAINT `booking_payments_access_hash_unique` UNIQUE(`access_hash`),
	CONSTRAINT `booking_payments_reference_unique` UNIQUE(`reference`),
	CONSTRAINT `booking_payments_payment_title_unique` UNIQUE(`payment_title`)
);
