CREATE TABLE `accounts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`username` text NOT NULL,
	`password_hash` text,
	`role` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `accounts_username_unique` ON `accounts` (`username`);--> statement-breakpoint
CREATE TABLE `auth_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `body_entries` (
	`account_id` integer NOT NULL,
	`type` text NOT NULL,
	`date` text NOT NULL,
	`value` real NOT NULL,
	PRIMARY KEY(`account_id`, `type`, `date`),
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `bonus_walks` (
	`account_id` integer NOT NULL,
	`date` text NOT NULL,
	`minutes` real NOT NULL,
	`source` text NOT NULL,
	PRIMARY KEY(`account_id`, `date`),
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `boss_wins` (
	`account_id` integer NOT NULL,
	`week` integer NOT NULL,
	`metric` text,
	`date` text NOT NULL,
	PRIMARY KEY(`account_id`, `week`),
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `check_ins` (
	`account_id` integer NOT NULL,
	`week` integer NOT NULL,
	`feel` text NOT NULL,
	`result` text NOT NULL,
	`submitted_on` text NOT NULL,
	PRIMARY KEY(`account_id`, `week`),
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `login_attempts` (
	`key` text PRIMARY KEY NOT NULL,
	`count` integer NOT NULL,
	`window_started_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `performances` (
	`account_id` integer NOT NULL,
	`id` text NOT NULL,
	`metric` text NOT NULL,
	`value` real NOT NULL,
	`date` text NOT NULL,
	PRIMARY KEY(`account_id`, `id`),
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `session_logs` (
	`account_id` integer NOT NULL,
	`session_id` text NOT NULL,
	`status` text NOT NULL,
	`date` text NOT NULL,
	`reason` text,
	`sets` text,
	`minutes` real,
	`km` real,
	`note` text,
	`details` text,
	`source` text NOT NULL,
	`verified` integer DEFAULT false NOT NULL,
	PRIMARY KEY(`account_id`, `session_id`),
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`account_id` integer PRIMARY KEY NOT NULL,
	`target_weight` real,
	`time_zone` text DEFAULT 'UTC' NOT NULL,
	`fixed_today` text,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade
);
