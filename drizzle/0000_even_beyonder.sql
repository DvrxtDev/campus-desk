CREATE TABLE `categories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categories_name_unique` ON `categories` (`name`);--> statement-breakpoint
CREATE TABLE `claims` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`item_id` integer NOT NULL,
	`claimant_id` integer NOT NULL,
	`evidence` text NOT NULL,
	`decision` text DEFAULT 'Pending' NOT NULL,
	`reviewer_id` integer,
	`decided_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `found_items`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`claimant_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`reviewer_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "valid_evidence" CHECK(length(trim(evidence)) > 0),
	CONSTRAINT "valid_decision" CHECK((decision='Pending' AND reviewer_id IS NULL AND decided_at IS NULL)
    OR (decision IN ('Approved','Rejected') AND reviewer_id IS NOT NULL AND decided_at IS NOT NULL))
);
--> statement-breakpoint
CREATE INDEX `claim_item` ON `claims` (`item_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `approved_item` ON `claims` (`item_id`) WHERE decision='Approved';--> statement-breakpoint
CREATE UNIQUE INDEX `pending_claim` ON `claims` (`item_id`,`claimant_id`) WHERE decision='Pending';--> statement-breakpoint
CREATE TABLE `found_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title` text NOT NULL,
	`details` text NOT NULL,
	`date` text NOT NULL,
	`category_id` integer NOT NULL,
	`location_id` integer NOT NULL,
	`reporter_id` integer NOT NULL,
	`photo` integer,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`reporter_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `locations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`building` text NOT NULL,
	`room` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `location` ON `locations` (`building`,`room`);--> statement-breakpoint
CREATE TABLE `lost_reports` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title` text NOT NULL,
	`details` text NOT NULL,
	`date` text NOT NULL,
	`category_id` integer NOT NULL,
	`location_id` integer NOT NULL,
	`owner_id` integer NOT NULL,
	`recovered_at` text,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `pickups` (
	`claim_id` integer PRIMARY KEY NOT NULL,
	`staff_id` integer NOT NULL,
	`collected_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`claim_id`) REFERENCES `claims`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`staff_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`digest` text PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`expires` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`role` text DEFAULT 'student' NOT NULL,
	`password_hash` text NOT NULL,
	CONSTRAINT "role" CHECK("users"."role" IN ('student','admin'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);