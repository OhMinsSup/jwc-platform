import { afterEach, describe, expect, it } from "vite-plus/test";

import { createFormsRepository } from "../src/forms";
import { createSqliteTestDb } from "../src/testing";
import type { SqliteTestDb } from "../src/testing";
import { TEST_DDL } from "./ddl";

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
