CREATE TABLE `lookup_verifications` (
	`id` text PRIMARY KEY NOT NULL,
	`phone_hash` text NOT NULL,
	`name_hash` text NOT NULL,
	`code_hash` text NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`used_at` integer
);
--> statement-breakpoint
CREATE INDEX `lookup_verifications_expires_idx` ON `lookup_verifications` (`expires_at`);--> statement-breakpoint
CREATE INDEX `lookup_verifications_phone_idx` ON `lookup_verifications` (`phone_hash`);