ALTER TABLE `found_items` ADD `intake_at` text;--> statement-breakpoint
ALTER TABLE `found_items` ADD `intake_by` integer REFERENCES users(id);--> statement-breakpoint
ALTER TABLE `found_items` ADD `storage_slot` text;--> statement-breakpoint
ALTER TABLE `found_items` ADD `assigned_staff_id` integer REFERENCES users(id);--> statement-breakpoint
ALTER TABLE `found_items` ADD `archived_at` text;--> statement-breakpoint
ALTER TABLE `found_items` ADD `archive_reason` text;--> statement-breakpoint
ALTER TABLE `found_items` ADD `inventory_revision` integer DEFAULT 1 NOT NULL;