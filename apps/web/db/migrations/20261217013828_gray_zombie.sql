CREATE TABLE `push_subscriptions` (
	`id` text PRIMARY KEY NOT NULL,
	`submission_id` text NOT NULL,
	`device_id` text NOT NULL,
	`endpoint_hash` text NOT NULL,
	`encrypted_subscription` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`submission_id`) REFERENCES `submission_keys`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `push_subscriptions_submission_device_uq` ON `push_subscriptions` (`submission_id`,`device_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `push_subscriptions_submission_endpoint_uq` ON `push_subscriptions` (`submission_id`,`endpoint_hash`);--> statement-breakpoint
CREATE INDEX `push_subscriptions_submission_idx` ON `push_subscriptions` (`submission_id`);