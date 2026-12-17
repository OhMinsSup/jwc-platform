import { afterEach, describe, expect, it } from "vite-plus/test";

import { createFormsRepository } from "../src/forms";
import { createSubmissionsRepository } from "../src/submissions";
import { createSqliteTestDb } from "../src/testing";
import type { SqliteTestDb } from "../src/testing";
import { TEST_DDL } from "./ddl";

/** 발행까지 마친 폼 하나 */
async function publish(
	repo: ReturnType<typeof createFormsRepository>,
	id: string,
): Promise<void> {
	await repo.insertForm({
		id,
		slug: id,
		status: "draft",
		draftDefinition: { title: id },
		sheetName: id,
		createdAt: 100,
		updatedAt: 100,
	});
	await repo.publishVersion(
		{
			id: `${id}-v1`,
			formId: id,
			version: 1,
			definition: { title: id },
			publishedAt: 200,
			publishedBy: "admin@example.org",
		},
		200,
	);
}

/** 링크 전용 폼(목록 숨김)과 신청 내역 찾기가 쓰는 쿼리 계약 */
describe("@jwc/db 목록 표시·신청 내역 찾기", () => {
	let active: SqliteTestDb | null = null;

	function openDb(): SqliteTestDb {
		active = createSqliteTestDb([TEST_DDL]);
		return active;
	}

	afterEach(() => {
		active?.close();
		active = null;
	});

	it("새 폼은 목록에 보이고, 링크 전용으로 바꾸면 공개 목록에서만 빠진다", async () => {
		const { db } = openDb();
		const repo = createFormsRepository(db);
		await publish(repo, "f1");
		await publish(repo, "f2");
		await repo.updateListed("f2", false, 300);
		const open = await repo.listOpenPublishedForms();
		const all = await repo.listPublishedForms();
		expect(open.map((row) => row.form.id)).toStrictEqual(["f1"]);
		expect(all.map((row) => row.form.id).toSorted()).toStrictEqual([
			"f1",
			"f2",
		]);
		await expect(repo.findFormSummaryById("f2")).resolves.toMatchObject({
			listed: false,
		});
		await expect(repo.findFormById("f1")).resolves.toMatchObject({
			listed: true,
		});
	});

	it("식별 해시 목록으로 저장된 키만 찾고, 빈 목록은 빈 결과다", async () => {
		const { db } = openDb();
		const forms = createFormsRepository(db);
		const repo = createSubmissionsRepository(db);
		await publish(forms, "f1");
		await repo.claimKey({
			id: "s1",
			formId: "f1",
			identityHash: "hash-stored",
			now: 10,
		});
		await repo.claimKey({
			id: "s2",
			formId: "f1",
			identityHash: "hash-unstored",
			now: 20,
		});
		const grant = await repo.acquireWriteLock("s1", 100, 500);
		await repo.markStored("s1", 150, grant?.leaseUntil ?? 0);
		const found = await repo.listStoredKeysByIdentity([
			"hash-stored",
			"hash-unstored",
			"hash-missing",
		]);
		expect(found.map((row) => row.id)).toStrictEqual(["s1"]);
		await expect(repo.listStoredKeysByIdentity([])).resolves.toStrictEqual([]);
	});
});
