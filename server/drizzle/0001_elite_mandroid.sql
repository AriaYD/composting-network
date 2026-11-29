CREATE TABLE `rice_redemptions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`rice_user_id` text NOT NULL,
	`rice_amount` integer NOT NULL,
	`rate` integer NOT NULL,
	`fertility` integer NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`transaction_id` text,
	`created_at` integer NOT NULL,
	`settled_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `rice_redeem_user_idx` ON `rice_redemptions` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `rice_redeem_rice_user_idx` ON `rice_redemptions` (`rice_user_id`);