import { readFileSync, readdirSync } from "node:fs";

import { createAdminInvitesRepository } from "@jwc/db/admin-invites";
import { createAuditRepository } from "@jwc/db/audit";
import { createFormsRepository } from "@jwc/db/forms";
import { createPushSubscriptionsRepository } from "@jwc/db/push-subscriptions";
import { createRateLimitStore } from "@jwc/db/rate-limit";
import { createSubmissionsRepository } from "@jwc/db/submissions";
import { createSqliteTestDb } from "@jwc/db/testing";
import { describe, expect, it } from "vite-plus/test";

function migrationSqlList(): string[] {
	const directory = new URL("../db/migrations/", import.meta.url);
	return readdirSync(directory)
		.filter((name) => name.endsWith(".sql"))
		.toSorted()
		.map((file) => readFileSync(new URL(file, directory), "utf-8"));
}

function migratedDatabase() {
	return createSqliteTestDb(migrationSqlList());
}

describe("인증 스키마 마이그레이션", () => {
	it("두 요청이 모두 계정 0개로 판단해도 최초 관리자는 하나만 저장된다", () => {
		const { sqlite, close } = migratedDatabase();
		try {
			const insert = sqlite.prepare(
				"INSERT INTO user (id, name, email, created_at, updated_at, bootstrap_admin) VALUES (?, '관리자', ?, 0, 0, ?)",
			);
			insert.run("first", "first@example.org", 1);
			expect(() => insert.run("second", "second@example.org", 1)).toThrow(
				/UNIQUE/u,
			);
			insert.run("invited", "invited@example.org", 0);
			expect(
				sqlite.prepare("SELECT count(*) AS total FROM user").get(),
			).toMatchObject({ total: 2 });
		} finally {
			close();
		}
	});

	it("인증 필드 기본값은 미인증이며 세션은 사용자 삭제 시 함께 삭제된다", () => {
		const { sqlite, close } = migratedDatabase();
		try {
			sqlite
				.prepare(
					"INSERT INTO user (id, name, email, created_at, updated_at) VALUES ('admin', '관리자', 'admin@example.org', 0, 0)",
				)
				.run();
			expect(
				sqlite
					.prepare("SELECT email_verified, phone_number_verified FROM user")
					.get(),
			).toMatchObject({ email_verified: 0, phone_number_verified: 0 });
			sqlite
				.prepare(
					"INSERT INTO session (id, expires_at, token, user_id, created_at, updated_at) VALUES ('sess', 1000, 'tok', 'admin', 0, 0)",
				)
				.run();
			sqlite.prepare("DELETE FROM user WHERE id = 'admin'").run();
			expect(
				sqlite.prepare("SELECT count(*) AS total FROM session").get(),
			).toMatchObject({ total: 0 });
		} finally {
			close();
		}
	});

	it("운영 마이그레이션 스키마에서 @jwc/db 저장소 전체가 호환 동작한다", async () => {
		const { db, sqlite, close } = migratedDatabase();
		try {
			const forms = createFormsRepository(db);
			const submissions = createSubmissionsRepository(db);
			const invites = createAdminInvitesRepository(db);
			const audit = createAuditRepository(db);
			const rateLimit = createRateLimitStore(db);

			sqlite
				.prepare(
					"INSERT INTO user (id, name, email, created_at, updated_at) VALUES ('u1', '관리자', 'admin@example.org', 1, 1)",
				)
				.run();
			await forms.insertForm({
				id: "f1",
				slug: "camp",
				status: "draft",
				draftDefinition: { title: "캠프" },
				sheetName: "camp",
				createdAt: 1,
				updatedAt: 1,
			});
			await forms.publishVersion(
				{
					id: "v1",
					formId: "f1",
					version: 1,
					definition: { title: "캠프" },
					publishedAt: 2,
					publishedBy: "admin@example.org",
				},
				2,
			);
			const key = await submissions.claimKey({
				id: "s1",
				formId: "f1",
				identityHash: "h1",
				now: 3,
			});
			await invites.insertInvite({
				id: "i1",
				codeHash: "c1",
				email: "next@example.org",
				createdBy: "u1",
				createdAt: 4,
				expiresAt: 1000,
			});
			await audit.insert({
				id: "a1",
				actorId: "u1",
				action: "form.published",
				targetType: "form",
				targetId: "f1",
				at: 5,
			});
			await expect(forms.listForms()).resolves.toHaveLength(1);
			expect(key?.revision).toBe(1);
			await expect(invites.listRecentInvites(10)).resolves.toHaveLength(1);
			await expect(audit.listRecent(10)).resolves.toHaveLength(1);
			await expect(rateLimit.hit("k1", 10, 100)).resolves.toBe(1);
		} finally {
			close();
		}
	});

	it("운영 마이그레이션 스키마에서 폼 삭제 시 버전·응답 키·발송 기록이 연쇄 삭제되고 감사 기록은 남는다", async () => {
		const { db, sqlite, close } = migratedDatabase();
		try {
			const forms = createFormsRepository(db);
			const submissions = createSubmissionsRepository(db);
			const push = createPushSubscriptionsRepository(db);
			const audit = createAuditRepository(db);
			await forms.insertForm({
				id: "f-del",
				slug: "camp-del",
				status: "draft",
				draftDefinition: { title: "삭제 캠프" },
				sheetName: "camp-del",
				createdAt: 1,
				updatedAt: 1,
			});
			await forms.publishVersion(
				{
					id: "v-del",
					formId: "f-del",
					version: 1,
					definition: { title: "삭제 캠프" },
					publishedAt: 2,
					publishedBy: "admin@example.org",
				},
				2,
			);
			await submissions.claimKey({
				id: "s-del",
				formId: "f-del",
				identityHash: "h-del",
				now: 3,
			});
			await submissions.claimDelivery({
				id: "m-del",
				submissionId: "s-del",
				kind: "onCreate",
				idempotencyKey: "s-del:onCreate:1",
				status: "logged",
				createdAt: 4,
			});
			await push.upsertSubscription({
				id: "p-del",
				submissionId: "s-del",
				deviceId: "dev-del",
				endpointHash: "eh-del",
				encryptedSubscription: "enc-del",
				createdAt: 4,
				updatedAt: 4,
			});
			await audit.insert({
				id: "a-del",
				actorId: "u1",
				action: "form.deleted",
				targetType: "form",
				targetId: "f-del",
				at: 5,
			});

			await expect(forms.deleteForm("f-del")).resolves.toMatchObject({
				id: "f-del",
				slug: "camp-del",
				status: "open",
				publishedVersionId: "v-del",
			});
			expect(
				sqlite
					.prepare(
						"SELECT (SELECT count(*) FROM forms WHERE id = 'f-del') AS forms, (SELECT count(*) FROM form_versions WHERE form_id = 'f-del') AS versions, (SELECT count(*) FROM submission_keys WHERE form_id = 'f-del') AS keys, (SELECT count(*) FROM message_log WHERE submission_id = 's-del') AS logs, (SELECT count(*) FROM push_subscriptions WHERE submission_id = 's-del') AS pushes",
					)
					.get(),
			).toMatchObject({ forms: 0, versions: 0, keys: 0, logs: 0, pushes: 0 });
			await expect(audit.listRecent(10)).resolves.toHaveLength(1);
		} finally {
			close();
		}
	});
});
