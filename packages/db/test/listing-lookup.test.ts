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

	it("단일 JOIN 조회는 draftDefinition을 읽지 않고 저장된 응답과 편집기 버전을 함께 돌려준다", async () => {
		const { db } = openDb();
		const forms = createFormsRepository(db);
		const submissions = createSubmissionsRepository(db);
		await publish(forms, "f1");
		await submissions.claimKey({
			id: "s1",
			formId: "f1",
			identityHash: "hash-1",
			now: 10,
		});
		await expect(
			submissions.findStoredSubmissionWithForm("s1"),
		).resolves.toBeUndefined();
		const grant = await submissions.acquireWriteLock("s1", 100, 500);
		await submissions.markStored("s1", 150, grant?.leaseUntil ?? 0);
		const joined = await submissions.findStoredSubmissionWithForm("s1");
		expect(joined?.key.id).toBe("s1");
		expect(joined?.version.id).toBe("f1-v1");
		expect("draftDefinition" in (joined?.form ?? {})).toBe(false);
		const editor = await forms.findFormEditorById("f1");
		expect(editor?.publishedVersion?.id).toBe("f1-v1");
	});

	it("저장 완료된 응답 키는 editId 없이 덮어쓸 수 없고 소유 editId가 일치할 때만 revision을 올린다", async () => {
		const { db } = openDb();
		const forms = createFormsRepository(db);
		const repo = createSubmissionsRepository(db);
		await publish(forms, "f1");
		await repo.claimKey({
			id: "s1",
			formId: "f1",
			identityHash: "hash-1",
			now: 10,
		});
		const grant = await repo.acquireWriteLock("s1", 100, 500);
		await repo.markStored("s1", 150, grant?.leaseUntil ?? 0);

		await expect(
			repo.claimKey({
				id: "s-dup",
				formId: "f1",
				identityHash: "hash-1",
				now: 200,
			}),
		).resolves.toBeNull();
		await expect(
			repo.claimKey({
				editId: "wrong-id",
				id: "s-wrong",
				formId: "f1",
				identityHash: "hash-1",
				now: 201,
			}),
		).resolves.toBeNull();
		await expect(
			repo.claimKey({
				editId: "s1",
				id: "s-edit",
				formId: "f1",
				identityHash: "hash-1",
				now: 202,
			}),
		).resolves.toStrictEqual({
			id: "s1",
			revision: 2,
			createdAt: 10,
			storedAt: 150,
		});
	});
});
