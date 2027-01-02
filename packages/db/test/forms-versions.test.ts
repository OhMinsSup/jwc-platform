import { afterEach, describe, expect, it } from "vite-plus/test";

import { createFormsRepository } from "../src/forms";
import { createSqliteTestDb } from "../src/testing";
import type { SqliteTestDb } from "../src/testing";
import { TEST_DDL } from "./ddl";

describe("forms: 초안 저장", () => {
	it("내가 연 뒤로 바뀌지 않은 초안만 저장하고 새 번호를 돌려준다", async () => {
		const { close, db } = createSqliteTestDb([TEST_DDL]);
		try {
			const repo = createFormsRepository(db);
			await repo.insertForm({
				id: "f1",
				slug: "retreat",
				draftDefinition: { title: "처음" },
				sheetName: "retreat",
				createdAt: 100,
				updatedAt: 100,
			});
			const opened = await repo.findFormById("f1");
			const revision = opened?.draftRevision ?? Number.NaN;

			const first = await repo.updateDraft(
				"f1",
				{ definition: { title: "먼저" }, revision },
				200,
			);
			expect(first).toBe(revision + 1);
			await expect(
				repo.updateDraft(
					"f1",
					{ definition: { title: "나중" }, revision },
					300,
				),
			).resolves.toBeUndefined();
			await expect(repo.findFormById("f1")).resolves.toMatchObject({
				draftDefinition: { title: "먼저" },
				draftRevision: first,
				updatedAt: 200,
			});
		} finally {
			close();
		}
	});

	it("접수 상태나 시트 위치를 바꿔도 초안 번호는 그대로다", async () => {
		const { close, db } = createSqliteTestDb([TEST_DDL]);
		try {
			const repo = createFormsRepository(db);
			await repo.insertForm({
				id: "f1",
				slug: "retreat",
				draftDefinition: { title: "처음" },
				sheetName: "retreat",
				createdAt: 100,
				updatedAt: 100,
			});
			await repo.updateListed("f1", false, 200);
			await repo.updateSheetLocation(
				"f1",
				{ sheetName: "other", spreadsheetId: null },
				300,
			);
			await expect(
				repo.updateDraft("f1", { definition: {}, revision: 0 }, 400),
			).resolves.toBe(1);
		} finally {
			close();
		}
	});
});

describe("forms: 이전 발행 버전 조회", () => {
	let active: SqliteTestDb | null = null;

	afterEach(() => {
		active?.close();
		active = null;
	});

	it("현재 발행 버전 바로 이전 버전을 돌려준다", async () => {
		active = createSqliteTestDb([TEST_DDL]);
		const repo = createFormsRepository(active.db);
		await repo.insertForm({
			id: "f1",
			slug: "retreat",
			status: "draft",
			draftDefinition: { title: "초안" },
			sheetName: "retreat",
			createdAt: 100,
			updatedAt: 100,
		});
		await repo.publishVersion(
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
		await repo.publishVersion(
			{
				id: "v2",
				formId: "f1",
				version: 2,
				definition: { title: "발행2" },
				publishedAt: 300,
				publishedBy: "admin@example.org",
			},
			300,
		);
		const previous = await repo.findPreviousVersion("f1", "v2");
		expect(previous?.id).toBe("v1");
		await expect(repo.findPreviousVersion("f1", "v1")).resolves.toMatchObject({
			id: "v2",
		});
	});
});

describe("forms: 응답 시트 위치", () => {
	it("악센트가 있는 대문자 탭 이름도 저장된 이름 그대로 찾는다", async () => {
		const { close, db } = createSqliteTestDb([TEST_DDL]);
		try {
			const repo = createFormsRepository(db);
			await repo.insertForm({
				id: "f1",
				slug: "summer",
				draftDefinition: { title: "여름" },
				sheetName: "ÉTÉ 2027",
				createdAt: 100,
				updatedAt: 100,
			});
			await expect(
				repo.listFormsBySheetName("ÉTÉ 2027"),
			).resolves.toMatchObject([{ id: "f1" }]);
		} finally {
			close();
		}
	});
});
