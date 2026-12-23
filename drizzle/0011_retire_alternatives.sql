-- Refuse to retire populated legacy data. Run the separate backfill after 0010.
ALTER TABLE lost_reports ADD COLUMN migration_guard INTEGER
  CHECK (alternatives IS NULL OR alternatives='[]');
--> statement-breakpoint
ALTER TABLE lost_reports DROP COLUMN migration_guard;
--> statement-breakpoint
ALTER TABLE lost_reports DROP COLUMN alternatives;
