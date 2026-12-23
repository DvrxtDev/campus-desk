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
--> statement-breakpoint
CREATE UNIQUE INDEX `report_location_position` ON `report_locations` (`report_id`,`position`);--> statement-breakpoint
CREATE INDEX `report_location_lookup` ON `report_locations` (`location_id`,`report_id`);