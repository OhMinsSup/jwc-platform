import { readFileSync, readdirSync } from "node:fs";

import { createFormsRepository } from "@jwc/db/forms";
import { createPushSubscriptionsRepository } from "@jwc/db/push-subscriptions";
import { createSubmissionsRepository } from "@jwc/db/submissions";
import { createSqliteTestDb } from "@jwc/db/testing";
import { describe, expect, it } from "vite-plus/test";

import { AUDIT_ACTION_LABELS } from "../src/features/admin-access/domain/admin-access";

function migrationSqlList(): string[] {
	const directory = new URL("../db/migrations/", import.meta.url);
	return readdirSync(directory)
		.filter((name) => name.endsWith(".sql"))
		.toSorted()
		.map((file) => readFileSync(new URL(file, directory), "utf-8"));
}

describe("폼 삭제 계약", () => {
	it("발행된 폼을 한 쿼리로 삭제해 메타데이터를 반환하고 연관 기록을 연쇄 정리한다", async () => {
		const { db, sqlite, close } = createSqliteTestDb(migrationSqlList());
		try {
			const formsRepo = createFormsRepository(db);
			const submissionsRepo = createSubmissionsRepository(db);
			const pushRepo = createPushSubscriptionsRepository(db);
			await formsRepo.insertForm({
				id: "form-1",
				slug: "summer-camp",
				status: "draft",
				draftDefinition: { title: "여름 수련회" },
				sheetName: "summer-camp",
				createdAt: 100,
				updatedAt: 100,
			});
			await formsRepo.publishVersion(
				{
					id: "ver-1",
					formId: "form-1",
					version: 1,
					definition: { title: "여름 수련회" },
					publishedAt: 200,
					publishedBy: "admin@example.org",
				},
				200,
			);
			await submissionsRepo.claimKey({
				id: "sub-1",
				formId: "form-1",
				identityHash: "h1",
				now: 210,
			});
			await pushRepo.upsertSubscription({
				id: "push-1",
				submissionId: "sub-1",
				deviceId: "dev-1",
				endpointHash: "eh-1",
				encryptedSubscription: "enc-1",
				createdAt: 220,
				updatedAt: 220,
			});

			const deleted = await formsRepo.deleteForm("form-1");
			expect(deleted).toMatchObject({
				id: "form-1",
				slug: "summer-camp",
				status: "open",
				publishedVersionId: "ver-1",
			});
			await expect(formsRepo.deleteForm("form-1")).resolves.toBeUndefined();
			expect(
				sqlite
					.prepare(
						"SELECT (SELECT count(*) FROM form_versions) AS versions, (SELECT count(*) FROM submission_keys) AS keys, (SELECT count(*) FROM push_subscriptions) AS pushes",
					)
					.get(),
			).toMatchObject({ versions: 0, keys: 0, pushes: 0 });
			expect(AUDIT_ACTION_LABELS["form.deleted"]).toBe("폼 삭제");
		} finally {
			close();
		}
	});

	it("없는 폼 ID는 undefined를 반환한다", async () => {
		const { db, close } = createSqliteTestDb(migrationSqlList());
		try {
			const formsRepo = createFormsRepository(db);
			await expect(formsRepo.deleteForm("missing")).resolves.toBeUndefined();
		} finally {
			close();
		}
	});
});
