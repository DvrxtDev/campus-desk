-- Campus Lost & Found System reference schema derived from migrations 0000–0011. Use npm run db:local for setup.
PRAGMA foreign_keys=ON;

CREATE TABLE `categories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL
);

CREATE TABLE `claims` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`item_id` integer NOT NULL,
	`claimant_id` integer NOT NULL,
	`evidence` text NOT NULL,
	`decision` text DEFAULT 'Pending' NOT NULL,
	`reviewer_id` integer,
	`decided_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL, `verification_state` text DEFAULT 'Submitted' NOT NULL, `proof_request` text, `proof_response` text, `in_person_required` integer DEFAULT 0 NOT NULL, `revision` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `found_items`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`claimant_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`reviewer_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "valid_evidence" CHECK(length(trim(evidence)) > 0),
	CONSTRAINT "valid_decision" CHECK((decision='Pending' AND reviewer_id IS NULL AND decided_at IS NULL)
    OR (decision IN ('Approved','Rejected') AND reviewer_id IS NOT NULL AND decided_at IS NOT NULL))
);

CREATE TABLE `found_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title` text NOT NULL,
	`details` text NOT NULL,
	`date` text NOT NULL,
	`category_id` integer NOT NULL,
	`location_id` integer NOT NULL,
	`reporter_id` integer NOT NULL,
	`photo` integer, `image_key` text, `location_note` text, `pin_x` integer, `pin_y` integer, `desk_id` integer REFERENCES collection_desks(id), `event_time` text, `intake_at` text, `intake_by` integer REFERENCES users(id), `storage_slot` text, `assigned_staff_id` integer REFERENCES users(id), `archived_at` text, `archive_reason` text, `inventory_revision` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`reporter_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);

CREATE TABLE `locations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`building` text NOT NULL,
	`room` text NOT NULL
);

CREATE TABLE `lost_reports` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title` text NOT NULL,
	`details` text NOT NULL,
	`date` text NOT NULL,
	`category_id` integer NOT NULL,
	`location_id` integer NOT NULL,
	`owner_id` integer NOT NULL,
	`recovered_at` text, `image_key` text, `location_note` text, `pin_x` integer, `pin_y` integer, `noticed_at` text, `event_time` text,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);

CREATE TABLE `pickups` (
	`claim_id` integer PRIMARY KEY NOT NULL,
	`staff_id` integer NOT NULL,
	`collected_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`claim_id`) REFERENCES `claims`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`staff_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);

CREATE TABLE `sessions` (
	`digest` text PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`expires` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);

CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`role` text DEFAULT 'student' NOT NULL,
	`password_hash` text NOT NULL,
	CONSTRAINT "role" CHECK("users"."role" IN ('student','admin'))
);

CREATE TABLE `staff_desk_assignments` (
	`user_id` integer NOT NULL,
	`desk_id` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `staff_profiles`(`user_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`desk_id`) REFERENCES `collection_desks`(`id`) ON UPDATE no action ON DELETE no action
);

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

CREATE TABLE `collection_desks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`campus` integer NOT NULL
);

CREATE TABLE `staff_profiles` (
	`user_id` integer PRIMARY KEY NOT NULL,
	`permission` text NOT NULL,
	`active` integer DEFAULT 1 NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL, `edit_id` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "permission_type" CHECK(permission IN ('staff','admin')),
	CONSTRAINT "active_flag" CHECK(active IN (0,1))
);

CREATE TABLE `match_notifications` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`report_id` integer NOT NULL,
	`item_id` integer NOT NULL,
	`read_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`report_id`) REFERENCES `lost_reports`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`item_id`) REFERENCES `found_items`(`id`) ON UPDATE no action ON DELETE cascade
);

CREATE TABLE `claim_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`claim_id` integer NOT NULL,
	`actor_id` integer,
	`event` text NOT NULL,
	`detail` text DEFAULT '' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`claim_id`) REFERENCES `claims`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);

CREATE TABLE `pickup_passes` (
	`claim_id` integer PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`expires_at` text NOT NULL,
	`used_at` text,
	FOREIGN KEY (`claim_id`) REFERENCES `claims`(`id`) ON UPDATE no action ON DELETE cascade
);

CREATE TABLE `auth_signing_keys` (
	`id` integer PRIMARY KEY NOT NULL,
	`secret` text NOT NULL,
	CONSTRAINT "one_signing_key" CHECK("auth_signing_keys"."id" = 1)
);

CREATE TABLE `report_locations` (
	`report_id` integer NOT NULL,
	`location_id` integer NOT NULL,
	`position` integer NOT NULL,
	`pin_x` integer,
	`pin_y` integer,
	PRIMARY KEY(`report_id`, `location_id`),
	FOREIGN KEY (`report_id`) REFERENCES `lost_reports`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "alternative_slot" CHECK("report_locations"."position" IN (1, 2)),
	CONSTRAINT "alternative_pin" CHECK(("report_locations"."pin_x" IS NULL) = ("report_locations"."pin_y" IS NULL))
);

CREATE UNIQUE INDEX `categories_name_unique` ON `categories` (`name`);

CREATE INDEX `claim_item` ON `claims` (`item_id`);

CREATE UNIQUE INDEX `approved_item` ON `claims` (`item_id`) WHERE decision='Approved';

CREATE UNIQUE INDEX `pending_claim` ON `claims` (`item_id`,`claimant_id`) WHERE decision='Pending';

CREATE UNIQUE INDEX `location` ON `locations` (`building`,`room`);

CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);

CREATE UNIQUE INDEX `staff_desk` ON `staff_desk_assignments` (`user_id`,`desk_id`);

CREATE INDEX `by_desk` ON `staff_desk_assignments` (`desk_id`);

CREATE INDEX `audit_target` ON `audit_logs` (`entity`,`target_id`);

CREATE UNIQUE INDEX `collection_desks_name_unique` ON `collection_desks` (`name`);

CREATE UNIQUE INDEX `notification_match` ON `match_notifications` (`report_id`,`item_id`);

CREATE INDEX `notification_inbox` ON `match_notifications` (`user_id`,`read_at`,`created_at`);

CREATE INDEX `claim_event_timeline` ON `claim_events` (`claim_id`,`created_at`);

CREATE UNIQUE INDEX `pickup_passes_code_unique` ON `pickup_passes` (`code`);

CREATE UNIQUE INDEX `report_location_position` ON `report_locations` (`report_id`,`position`);

CREATE INDEX `report_location_lookup` ON `report_locations` (`location_id`,`report_id`);
