import { afterEach, describe, expect, it } from "vite-plus/test";

import { createFormsRepository } from "../src/forms";
import {
	createPushSubscriptionsRepository,
	MAX_SUBSCRIPTIONS_PER_SUBMISSION,
} from "../src/push-subscriptions";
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

	it("입금 확인 푸시 후보는 구독·저장 완료·미발송 응답만 반환하고 선점·해제가 원자 동작한다", async () => {
		const { db } = openDb();
		const formsRepo = createFormsRepository(db);
		const submissionsRepo = createSubmissionsRepository(db);
		const pushRepo = createPushSubscriptionsRepository(db);
		await formsRepo.insertForm({
			id: "f1",
			slug: "camp",
			status: "open",
			draftDefinition: {},
			sheetName: "camp",
			createdAt: 1,
			updatedAt: 1,
		});
		await submissionsRepo.claimKey({
			id: "s1",
			formId: "f1",
			identityHash: "h1",
			now: 10,
		});
		await submissionsRepo.markStored("s1", 11, 0);
		await pushRepo.upsertSubscription({
			id: "p1",
			submissionId: "s1",
			deviceId: "dev-1",
			endpointHash: "eh-1",
			encryptedSubscription: "enc-1",
			createdAt: 12,
			updatedAt: 12,
		});

		await expect(
			pushRepo.listPendingPaymentPushCandidates(),
		).resolves.toStrictEqual([{ formId: "f1", submissionId: "s1" }]);
		await expect(
			submissionsRepo.claimPaymentPushNotification("s1", 100),
		).resolves.toBe(true);
		await expect(
			submissionsRepo.claimPaymentPushNotification("s1", 101),
		).resolves.toBe(false);
		await expect(
			pushRepo.listPendingPaymentPushCandidates(),
		).resolves.toStrictEqual([]);

		await submissionsRepo.releasePaymentPushNotification("s1", 100);
		await expect(
			pushRepo.listPendingPaymentPushCandidates(),
		).resolves.toStrictEqual([{ formId: "f1", submissionId: "s1" }]);
	});

	it("신청 1건당 구독 수는 상한(5건)을 넘지 않고 오래된 구독부터 원자적으로 정리한다", async () => {
		const { db } = openDb();
		const formsRepo = createFormsRepository(db);
		const submissionsRepo = createSubmissionsRepository(db);
		const pushRepo = createPushSubscriptionsRepository(db);
		await formsRepo.insertForm({
			id: "f1",
			slug: "cap",
			status: "open",
			draftDefinition: {},
			sheetName: "cap",
			createdAt: 1,
			updatedAt: 1,
		});
		await submissionsRepo.claimKey({
			id: "s1",
			formId: "f1",
			identityHash: "h1",
			now: 10,
		});
		for (let i = 1; i <= MAX_SUBSCRIPTIONS_PER_SUBMISSION + 2; i += 1) {
			// oxlint-disable-next-line no-await-in-loop -- 순차 등록 시 오래된 항목 정리 순서를 검증한다
			await pushRepo.upsertSubscription({
				id: `p-${i}`,
				submissionId: "s1",
				deviceId: `dev-${i}`,
				endpointHash: `eh-${i}`,
				encryptedSubscription: `enc-${i}`,
				createdAt: i * 10,
				updatedAt: i * 10,
			});
		}
		const remaining = await pushRepo.listBySubmissionId("s1");
		expect(remaining).toHaveLength(MAX_SUBSCRIPTIONS_PER_SUBMISSION);
		expect(remaining.map((row) => row.deviceId).toSorted()).toStrictEqual([
			"dev-3",
			"dev-4",
			"dev-5",
			"dev-6",
			"dev-7",
		]);
	});
});
