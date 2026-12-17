import { readFileSync, readdirSync } from "node:fs";

import { createFormsRepository } from "@jwc/db/forms";
import { createPushSubscriptionsRepository } from "@jwc/db/push-subscriptions";
import { createSubmissionsRepository } from "@jwc/db/submissions";
import { createSqliteTestDb } from "@jwc/db/testing";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { describe, expect, it, vi } from "vite-plus/test";

import { createPaymentNotice } from "../src/features/push/server/payment-notice";
import { createPaymentPushSync } from "../src/features/push/server/payment-sync";
import type { PaymentSyncRecord } from "../src/features/push/server/payment-sync";

function migrationSqlList(): string[] {
	const directory = new URL("../db/migrations/", import.meta.url);
	return readdirSync(directory)
		.filter((name) => name.endsWith(".sql"))
		.toSorted()
		.map((file) => readFileSync(new URL(file, directory), "utf-8"));
}

const CAMP_DEFINITION: FormDefinition = {
	schemaVersion: 1,
	title: "2027 수련회",
	timezone: "Asia/Seoul",
	identity: { fieldId: "phone" },
	fields: [
		{ id: "phone", type: "phone", label: "전화번호", required: true },
		{
			id: "is_vip",
			type: "boolean",
			label: "VIP",
			required: true,
			trueLabel: "예",
			falseLabel: "아니오",
		},
	],
	pages: [{ id: "p1", title: "기본", fieldIds: ["phone", "is_vip"] }],
	payment: {
		account: "은행 123",
		amount: { kind: "fixed", value: 30_000 },
		exemption: { fieldId: "is_vip", label: "VIP" },
	},
};

async function seedFormWithSubscriber(
	db: ReturnType<typeof createSqliteTestDb>["db"],
	args: { formId: string; slug: string; submissionId: string },
) {
	const formsRepo = createFormsRepository(db);
	const submissionsRepo = createSubmissionsRepository(db);
	const pushRepo = createPushSubscriptionsRepository(db);
	await formsRepo.insertForm({
		id: args.formId,
		slug: args.slug,
		status: "open",
		draftDefinition: CAMP_DEFINITION,
		sheetName: args.slug,
		createdAt: 1,
		updatedAt: 1,
	});
	await submissionsRepo.claimKey({
		id: args.submissionId,
		formId: args.formId,
		identityHash: `h-${args.submissionId}`,
		now: 10,
	});
	await submissionsRepo.markStored(args.submissionId, 11, 0);
	await pushRepo.upsertSubscription({
		id: `p-${args.submissionId}`,
		submissionId: args.submissionId,
		deviceId: `dev-${args.submissionId}`,
		endpointHash: `eh-${args.submissionId}`,
		encryptedSubscription: "enc",
		createdAt: 12,
		updatedAt: 12,
	});
	return { pushRepo, submissionsRepo };
}

describe("3시간 주기 시트 입금 확인 웹푸시 동기화", () => {
	it("시트에서 납입 완료된 대상만 1회 푸시 적재하고, 면제 대상은 대상에서 빼 다음 주기에 시트를 다시 읽지 않는다", async () => {
		const { db, close } = createSqliteTestDb(migrationSqlList());
		try {
			const { pushRepo, submissionsRepo } = await seedFormWithSubscriber(db, {
				formId: "f1",
				slug: "camp",
				submissionId: "s-paid",
			});
			await submissionsRepo.claimKey({
				id: "s-exempt",
				formId: "f1",
				identityHash: "h-exempt",
				now: 10,
			});
			await submissionsRepo.markStored("s-exempt", 11, 0);
			await pushRepo.upsertSubscription({
				id: "p-exempt",
				submissionId: "s-exempt",
				deviceId: "dev-exempt",
				endpointHash: "eh-exempt",
				encryptedSubscription: "enc",
				createdAt: 12,
				updatedAt: 12,
			});

			const records: PaymentSyncRecord[] = [
				{
					answers: { is_vip: false, phone: "01011112222" },
					id: "s-paid",
					paid: true,
				},
				{
					answers: { is_vip: true, phone: "01033334444" },
					id: "s-exempt",
					paid: true,
				},
			];
			const listRecords = vi.fn<() => Promise<readonly PaymentSyncRecord[]>>(
				() => Promise.resolve(records),
			);
			const enqueuePaymentPush = vi.fn<
				(title: string, submissionId: string) => Promise<number>
			>(() => Promise.resolve(1));

			const runSync = createPaymentPushSync({
				isPushConfigured: () => true,
				listPendingCandidates: pushRepo.listPendingPaymentPushCandidates,
				loadForm: () =>
					Promise.resolve({ definition: CAMP_DEFINITION, listRecords }),
				notifyPaid: createPaymentNotice({
					claim: submissionsRepo.claimPaymentPushNotification,
					enqueue: enqueuePaymentPush,
					release: submissionsRepo.releasePaymentPushNotification,
				}),
				settle: submissionsRepo.claimPaymentPushNotification,
			});

			await expect(runSync(1000)).resolves.toStrictEqual({
				failedForms: 0,
				formsChecked: 1,
				notified: 1,
			});
			expect(enqueuePaymentPush).toHaveBeenCalledExactlyOnceWith(
				"2027 수련회",
				"s-paid",
			);

			await expect(runSync(2000)).resolves.toStrictEqual({
				failedForms: 0,
				formsChecked: 0,
				notified: 0,
			});
			expect(enqueuePaymentPush).toHaveBeenCalledOnce();
			expect(listRecords).toHaveBeenCalledOnce();
		} finally {
			close();
		}
	});

	it("큐 적재 실패 시 선점을 해제해 다음 주기에 재시도하고, 한 폼의 시트 오류가 다른 폼 동기화를 막지 않는다", async () => {
		const { db, close } = createSqliteTestDb(migrationSqlList());
		try {
			const { pushRepo, submissionsRepo } = await seedFormWithSubscriber(db, {
				formId: "f-broken",
				slug: "broken",
				submissionId: "s-broken",
			});
			await seedFormWithSubscriber(db, {
				formId: "f-ok",
				slug: "ok",
				submissionId: "s-ok",
			});

			let shouldFailEnqueue = true;
			const enqueuePaymentPush = vi.fn<
				(title: string, submissionId: string) => Promise<number>
			>(() => {
				if (shouldFailEnqueue) {
					shouldFailEnqueue = false;
					return Promise.reject(new Error("queue down"));
				}
				return Promise.resolve(1);
			});

			const runSync = createPaymentPushSync({
				isPushConfigured: () => true,
				listPendingCandidates: pushRepo.listPendingPaymentPushCandidates,
				loadForm: (formId) => {
					if (formId === "f-broken") {
						return Promise.reject(new Error("sheets forbidden"));
					}
					return Promise.resolve({
						definition: CAMP_DEFINITION,
						listRecords: () =>
							Promise.resolve([
								{
									answers: { is_vip: false, phone: "01055556666" },
									id: "s-ok",
									paid: true,
								},
							]),
					});
				},
				notifyPaid: createPaymentNotice({
					claim: submissionsRepo.claimPaymentPushNotification,
					enqueue: enqueuePaymentPush,
					release: submissionsRepo.releasePaymentPushNotification,
				}),
				settle: submissionsRepo.claimPaymentPushNotification,
			});

			await expect(runSync(1000)).resolves.toStrictEqual({
				failedForms: 1,
				formsChecked: 2,
				notified: 0,
			});
			await expect(runSync(2000)).resolves.toStrictEqual({
				failedForms: 1,
				formsChecked: 2,
				notified: 1,
			});
			expect(enqueuePaymentPush).toHaveBeenCalledTimes(2);
		} finally {
			close();
		}
	});

	it("동기화 도중 구독이 사라져 실제 적재 건수가 0이면 notified를 늘리지 않는다", async () => {
		const { db, close } = createSqliteTestDb(migrationSqlList());
		try {
			const { pushRepo, submissionsRepo } = await seedFormWithSubscriber(db, {
				formId: "f-zero",
				slug: "zero",
				submissionId: "s-zero",
			});
			const runSync = createPaymentPushSync({
				isPushConfigured: () => true,
				listPendingCandidates: pushRepo.listPendingPaymentPushCandidates,
				loadForm: () =>
					Promise.resolve({
						definition: CAMP_DEFINITION,
						listRecords: () =>
							Promise.resolve([
								{
									answers: { is_vip: false, phone: "01077778888" },
									id: "s-zero",
									paid: true,
								},
							]),
					}),
				notifyPaid: createPaymentNotice({
					claim: submissionsRepo.claimPaymentPushNotification,
					enqueue: () => Promise.resolve(0),
					release: submissionsRepo.releasePaymentPushNotification,
				}),
				settle: submissionsRepo.claimPaymentPushNotification,
			});

			await expect(runSync(3000)).resolves.toStrictEqual({
				failedForms: 0,
				formsChecked: 1,
				notified: 0,
			});
		} finally {
			close();
		}
	});

	it("회비가 없는 폼의 대상은 시트를 읽지 않고 대상에서 뺀다", async () => {
		const { db, close } = createSqliteTestDb(migrationSqlList());
		try {
			const { pushRepo, submissionsRepo } = await seedFormWithSubscriber(db, {
				formId: "f-free",
				slug: "free",
				submissionId: "s-free",
			});
			const { payment: _payment, ...freeDefinition } = CAMP_DEFINITION;
			const listRecords = vi.fn<() => Promise<readonly PaymentSyncRecord[]>>(
				() => Promise.resolve([]),
			);
			const runSync = createPaymentPushSync({
				isPushConfigured: () => true,
				listPendingCandidates: pushRepo.listPendingPaymentPushCandidates,
				loadForm: () =>
					Promise.resolve({ definition: freeDefinition, listRecords }),
				notifyPaid: () => Promise.resolve(true),
				settle: submissionsRepo.claimPaymentPushNotification,
			});

			await runSync(1000);

			expect(listRecords).not.toHaveBeenCalled();
			await expect(
				pushRepo.listPendingPaymentPushCandidates(),
			).resolves.toStrictEqual([]);
		} finally {
			close();
		}
	});
});
