ALTER TABLE `accounts` ADD `display_name` text;--> statement-breakpoint
ALTER TABLE `accounts` ADD `display_name_key` text;--> statement-breakpoint
ALTER TABLE `accounts` ADD `show_on_leaderboard` integer DEFAULT false NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `accounts_display_name_key_unique` ON `accounts` (`display_name_key`);