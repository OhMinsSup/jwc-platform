import { afterEach, describe, expect, it } from "vite-plus/test";

import { createAdminInvitesRepository } from "../src/admin-invites";
import { createAuditRepository } from "../src/audit";
import { createFormsRepository } from "../src/forms";
import { createRateLimitStore } from "../src/rate-limit";
import { createSubmissionsRepository, isStoredKey } from "../src/submissions";
import { createSqliteTestDb } from "../src/testing";
import type { SqliteTestDb } from "../src/testing";
import { TEST_DDL } from "./ddl";

describe("@jwc/db SQLite 저장소 계약", () => {
	let active: SqliteTestDb | null = null;

	function openDb(): SqliteTestDb {
		active = createSqliteTestDb([TEST_DDL]);
		return active;
	}

	afterEach(() => {
		active?.close();
		active = null;
	});

	it("forms: 생성 열 유니크 충돌과 대소문자 무시 탭 조회를 처리한다", async () => {
		const { db } = openDb();
		const repo = createFormsRepository(db);
		const inserted = await repo.insertForm({
			id: "f1",
			slug: "retreat",
			status: "draft",
			draftDefinition: { title: "수련회" },
			sheetName: "Retreat",
			createdAt: 100,
			updatedAt: 100,
		});
		const duplicateSheet = await repo.insertForm({
			id: "f2",
			slug: "retreat-2",
			status: "draft",
			draftDefinition: { title: "중복" },
			sheetName: "retreat",
			createdAt: 101,
			updatedAt: 101,
		});
		const sameName = await repo.listFormsBySheetName("  RETREAT ");
		const list = await repo.listForms();
		expect(inserted).toBe("inserted");
		expect(duplicateSheet).toBe("taken");
		expect(sameName.map((row) => row.id)).toStrictEqual(["f1"]);
		expect(list[0]).toMatchObject({
			id: "f1",
			draftTitle: "수련회",
			submissionCount: 0,
		});
	});

	it("forms: 버전 발행은 batch로 원자 처리하고 중복 버전 충돌 시 롤백한다", async () => {
		const { db } = openDb();
		const repo = createFormsRepository(db);
		await repo.insertForm({
			id: "f1",
			slug: "retreat",
			status: "draft",
			draftDefinition: { title: "초안" },
			sheetName: "retreat",
			createdAt: 100,
			updatedAt: 100,
		});
		const first = await repo.publishVersion(
			{
				id: "v1",
				formId: "f1",
				version: 1,
				definition: { title: "발행1" },
				publishedAt: 200,
				publishedBy: "admin@example.org",
			},
			200,
		);
		const conflict = await repo.publishVersion(
			{
				id: "v1-dup",
				formId: "f1",
				version: 1,
				definition: { title: "충돌" },
				publishedAt: 300,
				publishedBy: "admin@example.org",
			},
			300,
		);
		const published = await repo.findPublishedFormBySlug("retreat");
		expect(first).toBe("published");
		expect(conflict).toBe("conflict");
		expect(published?.form.publishedVersionId).toBe("v1");
		expect(published?.form.status).toBe("open");
		await expect(repo.latestVersionNumber("f1")).resolves.toBe(1);
	});

	it("forms: deleteForm은 버전·응답 키·발송 기록을 연쇄 삭제하고 감사 기록은 보존한다", async () => {
		const { db, sqlite } = openDb();
		const formsRepo = createFormsRepository(db);
		const submissionsRepo = createSubmissionsRepository(db);
		const auditRepo = createAuditRepository(db);
		await formsRepo.insertForm({
			id: "f1",
			slug: "retreat",
			status: "draft",
			draftDefinition: { title: "삭제 대상" },
			sheetName: "retreat",
			createdAt: 100,
			updatedAt: 100,
		});
		await formsRepo.publishVersion(
			{
				id: "v1",
				formId: "f1",
				version: 1,
				definition: { title: "삭제 대상" },
				publishedAt: 110,
				publishedBy: "admin@example.org",
			},
			110,
		);
		await submissionsRepo.claimKey({
			id: "s1",
			formId: "f1",
			identityHash: "hash-1",
			now: 120,
		});
		await submissionsRepo.claimDelivery({
			id: "m1",
			submissionId: "s1",
			kind: "onCreate",
			idempotencyKey: "s1:onCreate:1",
			status: "logged",
			createdAt: 130,
		});
		await auditRepo.insert({
			id: "a1",
			actorId: "u1",
			action: "form.deleted",
			targetType: "form",
			targetId: "f1",
			detail: { slug: "retreat", status: "open", published: true },
			requestId: "req-1",
			at: 140,
		});

		await expect(formsRepo.deleteForm("f1")).resolves.toMatchObject({
			id: "f1",
			slug: "retreat",
			status: "open",
			publishedVersionId: "v1",
		});
		await expect(formsRepo.deleteForm("f1")).resolves.toBeUndefined();
		expect(
			sqlite
				.prepare(
					"SELECT (SELECT count(*) FROM form_versions) AS versions, (SELECT count(*) FROM submission_keys) AS keys, (SELECT count(*) FROM message_log) AS logs",
				)
				.get(),
		).toMatchObject({ versions: 0, keys: 0, logs: 0 });
		await expect(auditRepo.listRecent(5)).resolves.toHaveLength(1);
		await expect(
			formsRepo.insertForm({
				id: "f2",
				slug: "retreat",
				status: "draft",
				draftDefinition: { title: "재생성" },
				sheetName: "Retreat",
				createdAt: 150,
				updatedAt: 150,
			}),
		).resolves.toBe("inserted");
	});

	it("submissions: claimKey upsert, CAS 쓰기 락, 저장 완료를 보장한다", async () => {
		const { db } = openDb();
		const formsRepo = createFormsRepository(db);
		const repo = createSubmissionsRepository(db);
		await formsRepo.insertForm({
			id: "f1",
			slug: "retreat",
			status: "open",
			draftDefinition: {},
			sheetName: "retreat",
			createdAt: 1,
			updatedAt: 1,
		});
		const first = await repo.claimKey({
			id: "s1",
			formId: "f1",
			identityHash: "hash-1",
			now: 10,
		});
		const second = await repo.claimKey({
			id: "s2",
			formId: "f1",
			identityHash: "hash-1",
			now: 20,
		});
		expect(first).toStrictEqual({
			id: "s1",
			revision: 1,
			createdAt: 10,
			storedAt: null,
		});
		expect(second).toStrictEqual({
			id: "s1",
			revision: 2,
			createdAt: 10,
			storedAt: null,
		});

		const grant = await repo.acquireWriteLock("s1", 100, 500);
		await expect(repo.acquireWriteLock("s1", 200, 500)).resolves.toBeNull();
		await repo.markStored("s1", 250, grant?.leaseUntil ?? 0);
		const stored = await repo.findKey("s1");
		expect(isStoredKey(stored)).toBe(true);
		expect(stored?.writeLockUntil).toBeNull();
	});

	it("submissions: 발송 멱등 키는 한 번만 선점되고 해제 후 재선점할 수 있다", async () => {
		const { db } = openDb();
		const formsRepo = createFormsRepository(db);
		const repo = createSubmissionsRepository(db);
		await formsRepo.insertForm({
			id: "f1",
			slug: "retreat",
			status: "open",
			draftDefinition: {},
			sheetName: "retreat",
			createdAt: 1,
			updatedAt: 1,
		});
		await repo.claimKey({
			id: "s1",
			formId: "f1",
			identityHash: "hash-1",
			now: 10,
		});
		const row = {
			id: "m1",
			submissionId: "s1",
			kind: "onCreate" as const,
			idempotencyKey: "s1:onCreate:1",
			status: "sent" as const,
			createdAt: 10,
		};
		await expect(repo.claimDelivery(row)).resolves.toBe(true);
		await expect(repo.claimDelivery({ ...row, id: "m2" })).resolves.toBe(false);
		await repo.releaseDeliveryClaim("m1");
		await expect(repo.claimDelivery({ ...row, id: "m3" })).resolves.toBe(true);
	});

	it("admin-invites·audit: 일회용 초대 선점과 탈퇴 관리자 감사 기록 보존을 보장한다", async () => {
		const { db, sqlite } = openDb();
		const invites = createAdminInvitesRepository(db);
		const audit = createAuditRepository(db);
		sqlite
			.prepare(
				"INSERT INTO user (id, name, email, created_at, updated_at) VALUES ('u1', '관리자', 'admin@example.org', 1, 1)",
			)
			.run();
		await invites.insertInvite({
			id: "inv1",
			codeHash: "hash-abc",
			email: "new@example.org",
			createdBy: "u1",
			createdAt: 10,
			expiresAt: 1000,
		});
		const claimed = await invites.claimInvite({
			codeHash: "hash-abc",
			email: "new@example.org",
			now: 100,
		});
		const replay = await invites.claimInvite({
			codeHash: "hash-abc",
			email: "new@example.org",
			now: 101,
		});
		await audit.insert({
			id: "a1",
			actorId: "u1",
			action: "form.created",
			targetType: "form",
			targetId: "f1",
			detail: { template: "blank" },
			requestId: "req-1",
			at: 200,
		});
		sqlite.prepare("DELETE FROM user WHERE id = 'u1'").run();
		const logs = await audit.listRecent(10);
		expect(claimed).toBe("inv1");
		expect(replay).toBeNull();
		expect(logs[0]).toMatchObject({ id: "a1", actorId: "u1", actorName: null });
		await expect(invites.countUsers()).resolves.toBe(0);
	});

	it("rate-limit: 고정 창 카운터는 창 만료 시 1로 초기화되고 만료 행을 정리한다", async () => {
		const { db } = openDb();
		const store = createRateLimitStore(db);
		await expect(store.hit("k1", 1000, 500)).resolves.toBe(1);
		await expect(store.hit("k1", 1200, 500)).resolves.toBe(2);
		await expect(store.hit("k1", 1500, 500)).resolves.toBe(1);
		await store.deleteExpired(2000);
		await expect(store.hit("k1", 2100, 500)).resolves.toBe(1);
	});
});
