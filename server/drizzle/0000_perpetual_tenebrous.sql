CREATE TABLE `activity_signups` (
	`activity_id` text NOT NULL,
	`user_id` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`activity_id`, `user_id`)
);
--> statement-breakpoint
CREATE TABLE `answers` (
	`id` text PRIMARY KEY NOT NULL,
	`question_id` text NOT NULL,
	`user_id` text NOT NULL,
	`role_label` text DEFAULT 'member' NOT NULL,
	`text` text NOT NULL,
	`endorsed` integer DEFAULT false NOT NULL,
	`endorsed_by` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `answers_question_idx` ON `answers` (`question_id`);--> statement-breakpoint
CREATE TABLE `comments` (
	`id` text PRIMARY KEY NOT NULL,
	`station_id` text NOT NULL,
	`user_id` text NOT NULL,
	`text` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `community_events` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`city` text NOT NULL,
	`district` text DEFAULT '' NOT NULL,
	`lat` real,
	`lng` real,
	`date` text NOT NULL,
	`time_text` text DEFAULT '' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`organizer_id` text NOT NULL,
	`organizer_type` text DEFAULT 'person' NOT NULL,
	`partner_id` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `feed_activities` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`place` text DEFAULT '' NOT NULL,
	`date` text NOT NULL,
	`time_text` text DEFAULT '' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`created_by` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `fertility_ledger` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`amount` integer NOT NULL,
	`source` text NOT NULL,
	`ref_id` text NOT NULL,
	`station_id` text,
	`text` text NOT NULL,
	`date` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ledger_source_ref_idx` ON `fertility_ledger` (`source`,`ref_id`);--> statement-breakpoint
CREATE INDEX `ledger_user_idx` ON `fertility_ledger` (`user_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `join_applications` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`identity` text NOT NULL,
	`nickname` text NOT NULL,
	`area` text NOT NULL,
	`phone` text DEFAULT '' NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`handled_by` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `knowledge_cards` (
	`id` text PRIMARY KEY NOT NULL,
	`category` text NOT NULL,
	`title` text NOT NULL,
	`meta` text DEFAULT '' NOT NULL,
	`signed_by` text,
	`sort` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `news_likes` (
	`post_id` text NOT NULL,
	`user_id` text NOT NULL,
	PRIMARY KEY(`post_id`, `user_id`)
);
--> statement-breakpoint
CREATE TABLE `news_posts` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`tag` text DEFAULT '' NOT NULL,
	`cover_url` text DEFAULT '' NOT NULL,
	`cover_caption` text DEFAULT '' NOT NULL,
	`cover_tone` integer DEFAULT 0 NOT NULL,
	`body` text DEFAULT '[]' NOT NULL,
	`author_id` text,
	`views` integer DEFAULT 0 NOT NULL,
	`likes_base` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `oauth_states` (
	`state` text PRIMARY KEY NOT NULL,
	`provider` text NOT NULL,
	`verifier` text NOT NULL,
	`next` text NOT NULL,
	`user_id` text,
	`expires_at` integer NOT NULL,
	`used` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE `questions` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`asker_id` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `records` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`station_id` text NOT NULL,
	`partner_id` text,
	`kind` text DEFAULT 'delivery' NOT NULL,
	`container_key` text NOT NULL,
	`count` integer DEFAULT 1 NOT NULL,
	`std_buckets` real NOT NULL,
	`photos` text DEFAULT '[]' NOT NULL,
	`date` text NOT NULL,
	`confirmed_by` text,
	`confirmed_at` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `records_once_per_day_idx` ON `records` (`user_id`,`station_id`,`date`) WHERE partner_id IS NULL;--> statement-breakpoint
CREATE INDEX `records_station_idx` ON `records` (`station_id`,`date`);--> statement-breakpoint
CREATE TABLE `rice_exchange_orders` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`rice_amount` integer NOT NULL,
	`rate` integer NOT NULL,
	`fertility` integer NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`rice_intent_id` text,
	`transaction_id` text,
	`expires_at` integer,
	`created_at` integer NOT NULL,
	`settled_at` integer
);
--> statement-breakpoint
CREATE INDEX `rice_orders_user_idx` ON `rice_exchange_orders` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `rice_orders_intent_idx` ON `rice_exchange_orders` (`rice_intent_id`);--> statement-breakpoint
CREATE TABLE `rice_publications` (
	`id` text PRIMARY KEY NOT NULL,
	`target_type` text NOT NULL,
	`target_id` text NOT NULL,
	`text` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`idempotency_key` text NOT NULL,
	`rice_user_id` text DEFAULT '' NOT NULL,
	`post_url` text DEFAULT '' NOT NULL,
	`uri` text DEFAULT '' NOT NULL,
	`cid` text DEFAULT '' NOT NULL,
	`published_by` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `rice_pub_target_idx` ON `rice_publications` (`target_type`,`target_id`);--> statement-breakpoint
CREATE TABLE `round_events` (
	`id` text PRIMARY KEY NOT NULL,
	`round_id` text NOT NULL,
	`type` text NOT NULL,
	`date` text NOT NULL,
	`text` text DEFAULT '' NOT NULL,
	`photo_url` text DEFAULT '' NOT NULL,
	`pass` integer
);
--> statement-breakpoint
CREATE INDEX `round_events_round_idx` ON `round_events` (`round_id`,`date`);--> statement-breakpoint
CREATE TABLE `rounds` (
	`id` text PRIMARY KEY NOT NULL,
	`station_id` text NOT NULL,
	`no` integer DEFAULT 1 NOT NULL,
	`title` text NOT NULL,
	`status` text DEFAULT 'filling' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `rounds_station_idx` ON `rounds` (`station_id`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`rice_token` text,
	`rice_token_expires_at` integer
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `station_images` (
	`id` text PRIMARY KEY NOT NULL,
	`station_id` text NOT NULL,
	`url` text DEFAULT '' NOT NULL,
	`caption` text DEFAULT '' NOT NULL,
	`is_cover` integer DEFAULT false NOT NULL,
	`sort` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `station_images_station_idx` ON `station_images` (`station_id`);--> statement-breakpoint
CREATE TABLE `station_profiles` (
	`station_id` text PRIMARY KEY NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`name` text DEFAULT '' NOT NULL,
	`area` text DEFAULT '' NOT NULL,
	`one_line` text DEFAULT '' NOT NULL,
	`intro` text DEFAULT '' NOT NULL,
	`tags` text DEFAULT '[]' NOT NULL,
	`address` text DEFAULT '' NOT NULL,
	`show_address` integer DEFAULT true NOT NULL,
	`contact` text DEFAULT '' NOT NULL,
	`show_contact` integer DEFAULT false NOT NULL,
	`guide` text DEFAULT '[]' NOT NULL,
	`warning` text DEFAULT '' NOT NULL,
	`open_hours` text DEFAULT '' NOT NULL,
	`extra_reject` text DEFAULT '' NOT NULL,
	`review_comment` text DEFAULT '' NOT NULL,
	`published` text,
	`updated_by` text,
	`updated_at` integer,
	`submitted_at` integer,
	`reviewed_at` integer
);
--> statement-breakpoint
CREATE TABLE `stations` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`name` text NOT NULL,
	`area` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'preparing' NOT NULL,
	`lat` real NOT NULL,
	`lng` real NOT NULL,
	`host_id` text,
	`category` text DEFAULT '' NOT NULL,
	`consign_slots` integer DEFAULT 0 NOT NULL,
	`benefits` text DEFAULT '[]' NOT NULL,
	`linked_station_id` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `task_claims` (
	`id` text PRIMARY KEY NOT NULL,
	`task_id` text NOT NULL,
	`user_id` text NOT NULL,
	`status` text DEFAULT 'claimed' NOT NULL,
	`confirmed_by` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `task_claims_once_idx` ON `task_claims` (`task_id`,`user_id`);--> statement-breakpoint
CREATE TABLE `tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`type` text DEFAULT '其他' NOT NULL,
	`place` text DEFAULT '' NOT NULL,
	`station_id` text,
	`time_text` text DEFAULT '' NOT NULL,
	`need` integer DEFAULT 1 NOT NULL,
	`reward` text DEFAULT 'free' NOT NULL,
	`reward_text` text DEFAULT '' NOT NULL,
	`reward_fertility` integer DEFAULT 0 NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`publisher_id` text NOT NULL,
	`publisher_type` text DEFAULT 'person' NOT NULL,
	`partner_id` text,
	`contact_after_claim` integer DEFAULT true NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`review_comment` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `test_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`round_id` text NOT NULL,
	`station_id` text NOT NULL,
	`requested_by` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`temperature` text DEFAULT '' NOT NULL,
	`moisture` text DEFAULT '' NOT NULL,
	`maturity` text DEFAULT '' NOT NULL,
	`pass` integer,
	`tested_by` text,
	`created_at` integer NOT NULL,
	`done_at` integer
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`semi_issuer` text,
	`semi_sub` text,
	`handle` text,
	`nickname` text NOT NULL,
	`phone` text,
	`role` text DEFAULT 'member' NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`visibility` text DEFAULT 'public' NOT NULL,
	`station_id` text,
	`nfc_bound` integer DEFAULT false NOT NULL,
	`rice_user_id` text,
	`rice_handle` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_semi_idx` ON `users` (`semi_issuer`,`semi_sub`);