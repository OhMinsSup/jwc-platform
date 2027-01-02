import { readFileSync, readdirSync } from "node:fs";

import { deriveDataKeys } from "@jwc/common/crypto";
import { bytesToBase64Url } from "@jwc/common/encoding";
import { createFormsRepository } from "@jwc/db/forms";
import { createPushSubscriptionsRepository } from "@jwc/db/push-subscriptions";
import { createSubmissionsRepository } from "@jwc/db/submissions";
import { createSqliteTestDb } from "@jwc/db/testing";
import type { PushDeliveryOutcome } from "@jwc/web-push/sender";
import { describe, expect, it } from "vite-plus/test";

import { filterPushTargetIds } from "../src/features/push/domain/push-policy";
import type { PushQueueMessage } from "../src/features/push/server/messages";
import { createPushService } from "../src/features/push/server/push-service";
import { buildSubmissionTable } from "../src/features/submissions/domain/submission-table";

const MASTER_KEY = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";

function migrationSqlList(): string[] {
	const directory = new URL("../db/migrations/", import.meta.url);
	return readdirSync(directory)
		.filter((name) => name.endsWith(".sql"))
		.toSorted()
		.map((file) => readFileSync(new URL(file, directory), "utf-8"));
}

async function generateTestSubscription() {
	const sub = await crypto.subtle.generateKey(
		{ name: "ECDH", namedCurve: "P-256" },
		true,
		["deriveBits"],
	);
	const subPub = new Uint8Array(
		await crypto.subtle.exportKey("raw", sub.publicKey),
	);
	return {
		endpoint: "https://fcm.googleapis.com/fcm/send/e2e-device-token",
		keys: {
			auth: bytesToBase64Url(crypto.getRandomValues(new Uint8Array(16))),
			p256dh: bytesToBase64Url(subPub),
		},
	};
}

describe("웹푸시 발송 대상 필터", () => {
	it("발송 대상(전체·미납자·납입 완료)에 맞는 submissionId만 골라낸다", () => {
		const table = buildSubmissionTable(0, [
			{
				amount: 30_000,
				cells: [],
				group: null,
				id: "unpaid-1",
				issueHeaders: [],
				paid: false,
				submittedAt: "2026-01-01",
			},
			{
				amount: 30_000,
				cells: [],
				group: null,
				id: "paid-1",
				issueHeaders: [],
				paid: true,
				submittedAt: "2026-01-02",
			},
			{
				amount: 0,
				cells: [],
				group: "VIP",
				id: "exempt-1",
				issueHeaders: [],
				paid: false,
				submittedAt: "2026-01-03",
			},
		]);
		expect(filterPushTargetIds(table, "all")).toStrictEqual([
			"unpaid-1",
			"paid-1",
			"exempt-1",
		]);
		expect(filterPushTargetIds(table, "unpaid")).toStrictEqual(["unpaid-1"]);
		expect(filterPushTargetIds(table, "paid")).toStrictEqual(["paid-1"]);
	});
});

describe("신청자 기기 웹푸시 서비스 오케스트레이션", () => {
	it("구독 암호화 저장·입금 확인 큐 적재·배달·410 만료 정리를 수행한다", async () => {
		const { db, close } = createSqliteTestDb(migrationSqlList());
		try {
			const formsRepo = createFormsRepository(db);
			const submissionsRepo = createSubmissionsRepository(db);
			const pushRepo = createPushSubscriptionsRepository(db);
			const subscription = await generateTestSubscription();
			await formsRepo.insertForm({
				id: "f1",
				slug: "camp",
				status: "open",
				draftDefinition: { title: "수련회" },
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

			const queued: PushQueueMessage[] = [];
			let nextOutcome: PushDeliveryOutcome = "sent";
			const service = createPushService({
				dataKeys: () => deriveDataKeys(MASTER_KEY),
				enqueueBatch: (messages) => {
					queued.push(...messages);
					return Promise.resolve();
				},
				findSubmissionKey: submissionsRepo.findKey,
				isPushConfigured: () => true,
				pushMode: () => "live",
				pushRepo,
				pushSender: () => ({ send: () => Promise.resolve(nextOutcome) }),
			});

			await service.registerDevice({
				deviceId: "device-anon-1",
				now: 20,
				submissionIds: ["s1"],
				subscription,
			});
			const [storedRow] = await pushRepo.listBySubmissionId("s1");
			expect(storedRow?.encryptedSubscription).not.toContain("fcm.googleapis");

			const count = await service.enqueuePaymentConfirmed("수련회", "s1");
			expect(count).toBe(1);
			await expect(service.deliverQueuedPush(queued[0])).resolves.toBe("sent");

			nextOutcome = "gone";
			await expect(service.deliverQueuedPush(queued[0])).resolves.toBe(
				"expired",
			);
			await expect(
				service.getDeviceStatus("s1", "device-anon-1"),
			).resolves.toStrictEqual({ subscribed: false });
		} finally {
			close();
		}
	});

	it("같은 기기가 두 신청을 구독한 뒤 하나만 해지하면 남은 구독 수(1)를 반환하고 나머지 구독을 유지한다", async () => {
		const { db, close } = createSqliteTestDb(migrationSqlList());
		try {
			const formsRepo = createFormsRepository(db);
			const submissionsRepo = createSubmissionsRepository(db);
			const pushRepo = createPushSubscriptionsRepository(db);
			const subscription = await generateTestSubscription();
			await formsRepo.insertForm({
				id: "f1",
				slug: "camp",
				status: "open",
				draftDefinition: { title: "수련회" },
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
			await submissionsRepo.claimKey({
				id: "s2",
				formId: "f1",
				identityHash: "h2",
				now: 12,
			});
			await submissionsRepo.markStored("s2", 13, 0);

			const service = createPushService({
				dataKeys: () => deriveDataKeys(MASTER_KEY),
				enqueueBatch: () => Promise.resolve(),
				findSubmissionKey: submissionsRepo.findKey,
				isPushConfigured: () => true,
				pushMode: () => "live",
				pushRepo,
				pushSender: () => ({ send: () => Promise.resolve("sent") }),
			});
			await expect(
				service.registerDevice({
					deviceId: "device-shared-1",
					now: 20,
					submissionIds: ["s1", "s2", "deleted-submission"],
					subscription,
				}),
			).resolves.toStrictEqual({ registered: 2 });
			await expect(
				service.registerDevice({
					deviceId: "device-shared-1",
					now: 21,
					submissionIds: ["deleted-submission", "s1"],
					subscription,
				}),
			).rejects.toMatchObject({ code: "not_found" });

			await expect(
				service.unregisterDevice("device-shared-1", ["s1"]),
			).resolves.toStrictEqual({ remainingForDevice: 1 });
			await expect(
				service.getDeviceStatus("s2", "device-shared-1"),
			).resolves.toStrictEqual({ subscribed: true });
			await expect(
				service.unregisterDevice("device-shared-1", ["s2"]),
			).resolves.toStrictEqual({ remainingForDevice: 0 });
		} finally {
			close();
		}
	});

	it("허용되지 않은 푸시 호스트와 곡선 밖 P-256 공개키는 등록 단계에서 invalid_input으로 거절한다", async () => {
		const { db, close } = createSqliteTestDb(migrationSqlList());
		try {
			const formsRepo = createFormsRepository(db);
			const submissionsRepo = createSubmissionsRepository(db);
			const pushRepo = createPushSubscriptionsRepository(db);
			const valid = await generateTestSubscription();
			await formsRepo.insertForm({
				id: "f1",
				slug: "camp",
				status: "open",
				draftDefinition: { title: "수련회" },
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
			const service = createPushService({
				dataKeys: () => deriveDataKeys(MASTER_KEY),
				enqueueBatch: () => Promise.resolve(),
				findSubmissionKey: submissionsRepo.findKey,
				isPushConfigured: () => true,
				pushMode: () => "live",
				pushRepo,
				pushSender: () => ({ send: () => Promise.resolve("sent") }),
			});
			await expect(
				service.registerDevice({
					deviceId: "dev-evil-1",
					now: 20,
					submissionIds: ["s1"],
					subscription: {
						endpoint: "https://evil.example/webhook",
						keys: valid.keys,
					},
				}),
			).rejects.toMatchObject({ code: "invalid_input" });

			const offCurve = new Uint8Array(65);
			offCurve[0] = 0x04;
			offCurve.fill(0xff, 1);
			await expect(
				service.registerDevice({
					deviceId: "dev-badkey-1",
					now: 21,
					submissionIds: ["s1"],
					subscription: {
						endpoint: valid.endpoint,
						keys: {
							auth: valid.keys.auth,
							p256dh: bytesToBase64Url(offCurve),
						},
					},
				}),
			).rejects.toMatchObject({ code: "invalid_input" });
		} finally {
			close();
		}
	});
});
