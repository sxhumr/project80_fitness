CREATE TABLE `health_days` (
	`account_id` integer NOT NULL,
	`date` text NOT NULL,
	`steps` integer,
	`sleep_minutes` integer,
	PRIMARY KEY(`account_id`, `date`),
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `body_entries` ADD `source` text DEFAULT 'manual' NOT NULL;