/** `@jwc/db` 단위 테스트용 SQLite DDL (운영 마이그레이션 호환은 apps/web/test/auth-migration.test.ts가 검증한다). */
export const TEST_DDL = `
CREATE TABLE user (
	id text PRIMARY KEY NOT NULL,
	name text NOT NULL,
	email text NOT NULL UNIQUE,
	email_verified integer DEFAULT false NOT NULL,
	image text,
	phone_number text UNIQUE,
	phone_number_verified integer DEFAULT false NOT NULL,
	bootstrap_admin integer DEFAULT false NOT NULL,
	created_at integer NOT NULL,
	updated_at integer NOT NULL
);
CREATE UNIQUE INDEX user_bootstrap_uq ON user (bootstrap_admin) WHERE bootstrap_admin = 1;
CREATE TABLE forms (
	id text PRIMARY KEY NOT NULL,
	slug text NOT NULL UNIQUE,
	status text DEFAULT 'draft' NOT NULL,
	draft_definition text NOT NULL,
	draft_revision integer DEFAULT 0 NOT NULL,
	published_version_id text,
	listed integer DEFAULT true NOT NULL,
	spreadsheet_id text,
	sheet_name text NOT NULL,
	spreadsheet_key text GENERATED ALWAYS AS (coalesce(spreadsheet_id, '')) VIRTUAL,
	sheet_name_key text GENERATED ALWAYS AS (lower(sheet_name)) VIRTUAL,
	created_at integer NOT NULL,
	updated_at integer NOT NULL
);
CREATE UNIQUE INDEX forms_sheet_location_key_uq ON forms (spreadsheet_key, sheet_name_key);
CREATE TABLE form_versions (
	id text PRIMARY KEY NOT NULL,
	form_id text NOT NULL REFERENCES forms(id) ON DELETE CASCADE,
	version integer NOT NULL,
	definition text NOT NULL,
	published_at integer NOT NULL,
	published_by text NOT NULL
);
CREATE UNIQUE INDEX form_versions_form_version_uq ON form_versions (form_id, version);
CREATE TABLE submission_keys (
	id text PRIMARY KEY NOT NULL,
	form_id text NOT NULL REFERENCES forms(id) ON DELETE CASCADE,
	identity_hash text NOT NULL,
	revision integer DEFAULT 1 NOT NULL,
	created_at integer NOT NULL,
	stored_at integer,
	write_lock_until integer,
	payment_push_notified_at integer
);
CREATE UNIQUE INDEX submission_keys_form_identity_uq ON submission_keys (form_id, identity_hash);
CREATE INDEX submission_keys_form_idx ON submission_keys (form_id);
CREATE TABLE message_log (
	id text PRIMARY KEY NOT NULL,
	submission_id text NOT NULL REFERENCES submission_keys(id) ON DELETE CASCADE,
	kind text NOT NULL,
	idempotency_key text NOT NULL,
	status text NOT NULL,
	provider_message_id text,
	error text,
	created_at integer NOT NULL
);
CREATE UNIQUE INDEX message_log_idempotency_uq ON message_log (idempotency_key);
CREATE TABLE push_subscriptions (
	id text PRIMARY KEY NOT NULL,
	submission_id text NOT NULL REFERENCES submission_keys(id) ON DELETE CASCADE,
	device_id text NOT NULL,
	endpoint_hash text NOT NULL,
	encrypted_subscription text NOT NULL,
	created_at integer NOT NULL,
	updated_at integer NOT NULL
);
CREATE UNIQUE INDEX push_subscriptions_submission_device_uq ON push_subscriptions (submission_id, device_id);
CREATE UNIQUE INDEX push_subscriptions_submission_endpoint_uq ON push_subscriptions (submission_id, endpoint_hash);
CREATE INDEX push_subscriptions_submission_idx ON push_subscriptions (submission_id);
CREATE TABLE rate_limit_buckets (
	key text PRIMARY KEY NOT NULL,
	count integer NOT NULL,
	window_start integer NOT NULL
);
CREATE TABLE admin_invites (
	id text PRIMARY KEY NOT NULL,
	code_hash text NOT NULL UNIQUE,
	email text NOT NULL,
	created_by text NOT NULL REFERENCES user(id) ON DELETE CASCADE,
	created_at integer NOT NULL,
	expires_at integer NOT NULL,
	used_at integer
);
CREATE TABLE audit_log (
	id text PRIMARY KEY NOT NULL,
	actor_id text NOT NULL,
	action text NOT NULL,
	target_type text NOT NULL,
	target_id text NOT NULL,
	detail text,
	request_id text,
	at integer NOT NULL
);
CREATE TABLE lookup_verifications (
	id text PRIMARY KEY NOT NULL,
	phone_hash text NOT NULL,
	name_hash text NOT NULL,
	code_hash text NOT NULL,
	attempts integer DEFAULT 0 NOT NULL,
	created_at integer NOT NULL,
	expires_at integer NOT NULL,
	used_at integer
);
CREATE INDEX lookup_verifications_expires_idx ON lookup_verifications (expires_at);
CREATE INDEX lookup_verifications_phone_idx ON lookup_verifications (phone_hash);
`;
