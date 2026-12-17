import { and, count, eq, inArray, isNotNull, isNull, or } from "drizzle-orm";

import type { Database } from "./client";
import { pushSubscriptions, submissionKeys } from "./schema/submissions";

/**
 * 신청자 기기 웹푸시 구독 저장소(D1).
 * 개인정보(이름·전화번호) 없이 submissionId + 익명 deviceId + 암호화된 구독 정보만 관리한다.
 */

export type PushSubscriptionRow = typeof pushSubscriptions.$inferSelect;
type PushSubscriptionInsert = typeof pushSubscriptions.$inferInsert;

const IN_CHUNK_SIZE = 80;

async function upsertSubscription(
	db: Database,
	row: PushSubscriptionInsert,
): Promise<void> {
	// 같은 기기 또는 같은 푸시 endpoint가 이미 등록되어 있으면 원자적으로 교체한다
	await db.batch([
		db
			.delete(pushSubscriptions)
			.where(
				and(
					eq(pushSubscriptions.submissionId, row.submissionId),
					or(
						eq(pushSubscriptions.deviceId, row.deviceId),
						eq(pushSubscriptions.endpointHash, row.endpointHash),
					),
				),
			),
		db.insert(pushSubscriptions).values(row),
	]);
}

async function deleteByDevice(
	db: Database,
	submissionId: string,
	deviceId: string,
): Promise<boolean> {
	const removed = await db
		.delete(pushSubscriptions)
		.where(
			and(
				eq(pushSubscriptions.submissionId, submissionId),
				eq(pushSubscriptions.deviceId, deviceId),
			),
		)
		.returning({ id: pushSubscriptions.id });
	return removed.length > 0;
}

async function existsForDevice(
	db: Database,
	submissionId: string,
	deviceId: string,
): Promise<boolean> {
	const row = await db
		.select({ id: pushSubscriptions.id })
		.from(pushSubscriptions)
		.where(
			and(
				eq(pushSubscriptions.submissionId, submissionId),
				eq(pushSubscriptions.deviceId, deviceId),
			),
		)
		.get();
	return row !== undefined;
}

async function listBySubmissionIds(
	db: Database,
	submissionIds: readonly string[],
): Promise<PushSubscriptionRow[]> {
	if (submissionIds.length === 0) {
		return [];
	}
	if (submissionIds.length <= IN_CHUNK_SIZE) {
		return await db
			.select()
			.from(pushSubscriptions)
			.where(inArray(pushSubscriptions.submissionId, submissionIds));
	}
	const queries = [];
	for (let i = 0; i < submissionIds.length; i += IN_CHUNK_SIZE) {
		const chunk = submissionIds.slice(i, i + IN_CHUNK_SIZE);
		queries.push(
			db
				.select()
				.from(pushSubscriptions)
				.where(inArray(pushSubscriptions.submissionId, chunk)),
		);
	}
	const [first, ...rest] = queries;
	if (!first) {
		return [];
	}
	const groups = await db.batch([first, ...rest]);
	return groups.flat();
}

async function countByDeviceId(
	db: Database,
	deviceId: string,
): Promise<number> {
	const row = await db
		.select({ total: count(pushSubscriptions.id) })
		.from(pushSubscriptions)
		.where(eq(pushSubscriptions.deviceId, deviceId))
		.get();
	return row?.total ?? 0;
}

export interface PendingPaymentPushCandidate {
	formId: string;
	submissionId: string;
}

function listPendingPaymentPushCandidates(
	db: Database,
): Promise<PendingPaymentPushCandidate[]> {
	return db
		.select({
			formId: submissionKeys.formId,
			submissionId: submissionKeys.id,
		})
		.from(pushSubscriptions)
		.innerJoin(
			submissionKeys,
			eq(pushSubscriptions.submissionId, submissionKeys.id),
		)
		.where(
			and(
				isNotNull(submissionKeys.storedAt),
				isNull(submissionKeys.paymentPushNotifiedAt),
			),
		)
		.groupBy(submissionKeys.id);
}

async function countByFormId(db: Database, formId: string): Promise<number> {
	const row = await db
		.select({ total: count(pushSubscriptions.id) })
		.from(pushSubscriptions)
		.innerJoin(
			submissionKeys,
			eq(pushSubscriptions.submissionId, submissionKeys.id),
		)
		.where(eq(submissionKeys.formId, formId))
		.get();
	return row?.total ?? 0;
}

export type PushSubscriptionsRepository = ReturnType<
	typeof createPushSubscriptionsRepository
>;

export function createPushSubscriptionsRepository(db: Database) {
	return {
		upsertSubscription: (row: PushSubscriptionInsert) =>
			upsertSubscription(db, row),
		deleteByDevice: (submissionId: string, deviceId: string) =>
			deleteByDevice(db, submissionId, deviceId),
		deleteById: async (id: string): Promise<void> => {
			await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, id));
		},
		findById: (id: string): Promise<PushSubscriptionRow | undefined> =>
			db
				.select()
				.from(pushSubscriptions)
				.where(eq(pushSubscriptions.id, id))
				.get(),
		existsForDevice: (submissionId: string, deviceId: string) =>
			existsForDevice(db, submissionId, deviceId),
		listBySubmissionId: (
			submissionId: string,
		): Promise<PushSubscriptionRow[]> =>
			db
				.select()
				.from(pushSubscriptions)
				.where(eq(pushSubscriptions.submissionId, submissionId)),
		listBySubmissionIds: (submissionIds: readonly string[]) =>
			listBySubmissionIds(db, submissionIds),
		countByDeviceId: (deviceId: string) => countByDeviceId(db, deviceId),
		countByFormId: (formId: string) => countByFormId(db, formId),
		listPendingPaymentPushCandidates: () =>
			listPendingPaymentPushCandidates(db),
	};
}
