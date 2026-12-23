CREATE TABLE `staff_desk_assignments` (
	`user_id` integer NOT NULL,
	`desk_id` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `staff_profiles`(`user_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`desk_id`) REFERENCES `collection_desks`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `staff_desk` ON `staff_desk_assignments` (`user_id`,`desk_id`);--> statement-breakpoint
CREATE INDEX `by_desk` ON `staff_desk_assignments` (`desk_id`);--> statement-breakpoint
CREATE TABLE `audit_logs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`actor_id` integer NOT NULL,
	`event` text NOT NULL,
	`entity` text NOT NULL,
	`target_id` integer NOT NULL,
	`detail` text DEFAULT '' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `audit_target` ON `audit_logs` (`entity`,`target_id`);--> statement-breakpoint
CREATE TABLE `collection_desks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`campus` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `collection_desks_name_unique` ON `collection_desks` (`name`);--> statement-breakpoint
CREATE TABLE `staff_profiles` (
	`user_id` integer PRIMARY KEY NOT NULL,
	`permission` text NOT NULL,
	`active` integer DEFAULT 1 NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "permission_type" CHECK(permission IN ('staff','admin')),
	CONSTRAINT "active_flag" CHECK(active IN (0,1))
);
--> statement-breakpoint
ALTER TABLE `found_items` ADD `desk_id` integer REFERENCES collection_desks(id);