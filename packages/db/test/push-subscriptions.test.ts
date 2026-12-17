import { afterEach, describe, expect, it } from "vite-plus/test";

import { createFormsRepository } from "../src/forms";
import { createPushSubscriptionsRepository } from "../src/push-subscriptions";
import { createSubmissionsRepository } from "../src/submissions";
import { createSqliteTestDb } from "../src/testing";
import type { SqliteTestDb } from "../src/testing";
import { TEST_DDL } from "./ddl";

describe("@jwc/db 웹푸시 구독 저장소 계약", () => {
	let active: SqliteTestDb | null = null;

	function openDb(): SqliteTestDb {
		active = createSqliteTestDb([TEST_DDL]);
		return active;
	}

	afterEach(() => {
		active?.close();
		active = null;
	});

	it("기기·엔드포인트 중복을 원자 교체하고 폼 삭제 시 연쇄 삭제한다", async () => {
		const { db } = openDb();
		const formsRepo = createFormsRepository(db);
		const submissionsRepo = createSubmissionsRepository(db);
		const pushRepo = createPushSubscriptionsRepository(db);
		await formsRepo.insertForm({
			id: "f1",
			slug: "push-form",
			status: "open",
			draftDefinition: {},
			sheetName: "push-form",
			createdAt: 1,
			updatedAt: 1,
		});
		await submissionsRepo.claimKey({
			id: "s1",
			formId: "f1",
			identityHash: "h1",
			now: 10,
		});
		await pushRepo.upsertSubscription({
			id: "p1",
			submissionId: "s1",
			deviceId: "dev-1",
			endpointHash: "eh-1",
			encryptedSubscription: "enc-1",
			createdAt: 10,
			updatedAt: 10,
		});
		await pushRepo.upsertSubscription({
			id: "p2",
			submissionId: "s1",
			deviceId: "dev-1",
			endpointHash: "eh-2",
			encryptedSubscription: "enc-2",
			createdAt: 20,
			updatedAt: 20,
		});
		await expect(pushRepo.existsForDevice("s1", "dev-1")).resolves.toBe(true);
		await expect(pushRepo.countByFormId("f1")).resolves.toBe(1);
		await expect(pushRepo.listBySubmissionIds(["s1"])).resolves.toMatchObject([
			{ id: "p2", encryptedSubscription: "enc-2" },
		]);
		await formsRepo.deleteForm("f1");
		await expect(pushRepo.countByFormId("f1")).resolves.toBe(0);
	});
});
