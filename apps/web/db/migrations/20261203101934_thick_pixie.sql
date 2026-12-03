-- void:allow-destructive
DROP TABLE `two_factor`;--> statement-breakpoint
ALTER TABLE `user` DROP COLUMN `two_factor_enabled`;