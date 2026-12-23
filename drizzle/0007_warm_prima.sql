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
--> statement-breakpoint
CREATE INDEX `claim_event_timeline` ON `claim_events` (`claim_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `pickup_passes` (
	`claim_id` integer PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`expires_at` text NOT NULL,
	`used_at` text,
	FOREIGN KEY (`claim_id`) REFERENCES `claims`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pickup_passes_code_unique` ON `pickup_passes` (`code`);--> statement-breakpoint
ALTER TABLE `claims` ADD `verification_state` text DEFAULT 'Submitted' NOT NULL;--> statement-breakpoint
ALTER TABLE `claims` ADD `proof_request` text;--> statement-breakpoint
ALTER TABLE `claims` ADD `proof_response` text;--> statement-breakpoint
ALTER TABLE `claims` ADD `in_person_required` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `claims` ADD `revision` integer DEFAULT 1 NOT NULL;