CREATE TABLE `google_oauth_records` (
	`id` varchar(191) NOT NULL,
	`revision` char(36) NOT NULL,
	`payload` text NOT NULL,
	CONSTRAINT `google_oauth_records_id` PRIMARY KEY(`id`)
);
