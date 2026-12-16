import { getTableName } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/sqlite-core";
import { describe, expect, it } from "vite-plus/test";

import { account, session, user, verification } from "../src/schema/auth";
import { forms, formVersions } from "../src/schema/forms";
import {
	adminInvites,
	auditLog,
	rateLimitBuckets,
} from "../src/schema/security";
import { messageLog, submissionKeys } from "../src/schema/submissions";

describe("@jwc/db D1 스키마 정의", () => {
	it("인증 테이블과 인덱스를 정의한다", () => {
		expect([
			getTableName(user),
			getTableName(session),
			getTableName(account),
			getTableName(verification),
		]).toStrictEqual(["user", "session", "account", "verification"]);
		expect(
			getTableConfig(user).indexes.map((item) => item.config.name),
		).toStrictEqual(["user_bootstrap_uq"]);
		expect(
			getTableConfig(session).foreignKeys.map((fk) =>
				getTableName(fk.reference().foreignTable),
			),
		).toStrictEqual(["user"]);
		expect(
			getTableConfig(account).foreignKeys.map((fk) =>
				getTableName(fk.reference().foreignTable),
			),
		).toStrictEqual(["user"]);
	});

	it("폼 테이블의 시트 위치 가상 생성 열과 유니크 인덱스를 유지한다", () => {
		const config = getTableConfig(forms);
		const generated = config.columns
			.filter((column) => column.generated !== undefined)
			.map((column) => ({
				name: column.name,
				mode: column.generated?.mode,
			}));
		expect(getTableName(forms)).toBe("forms");
		expect(getTableName(formVersions)).toBe("form_versions");
		expect(generated).toStrictEqual([
			{ name: "spreadsheet_key", mode: "virtual" },
			{ name: "sheet_name_key", mode: "virtual" },
		]);
		expect(config.indexes.map((item) => item.config.name)).toStrictEqual([
			"forms_sheet_location_key_uq",
		]);
		expect(
			getTableConfig(formVersions).indexes.map((item) => item.config.name),
		).toStrictEqual(["form_versions_form_version_uq"]);
	});

	it("응답 키와 발송 기록은 원본 답변 없이 유니크/멱등 제약만 둔다", () => {
		const keyConfig = getTableConfig(submissionKeys);
		const logConfig = getTableConfig(messageLog);
		expect([
			getTableName(submissionKeys),
			getTableName(messageLog),
		]).toStrictEqual(["submission_keys", "message_log"]);
		expect(keyConfig.indexes.map((item) => item.config.name)).toStrictEqual([
			"submission_keys_form_identity_uq",
			"submission_keys_form_idx",
		]);
		expect(logConfig.indexes.map((item) => item.config.name)).toStrictEqual([
			"message_log_idempotency_uq",
			"message_log_submission_kind_idx",
		]);
		expect(keyConfig.columns.map((column) => column.name)).not.toContain(
			"answers",
		);
	});

	it("보안·초대·감사 테이블과 외래 키 경계를 유지한다", () => {
		expect([
			getTableName(rateLimitBuckets),
			getTableName(adminInvites),
			getTableName(auditLog),
		]).toStrictEqual(["rate_limit_buckets", "admin_invites", "audit_log"]);
		expect(
			getTableConfig(adminInvites).foreignKeys.map((fk) =>
				getTableName(fk.reference().foreignTable),
			),
		).toStrictEqual(["user"]);
		// 감사 기록은 관리자 탈퇴 후에도 남기기 위해 user FK를 두지 않는다
		expect(getTableConfig(auditLog).foreignKeys).toStrictEqual([]);
	});
});
