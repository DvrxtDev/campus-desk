CREATE TABLE `auth_signing_keys` (
	`id` integer PRIMARY KEY NOT NULL,
	`secret` text NOT NULL,
	CONSTRAINT "one_signing_key" CHECK("auth_signing_keys"."id" = 1)
);
