import { messageLog, submissionKeys } from "@schema";
import { and, db, eq, isNotNull, isNull, lt, or, sql } from "void/db";

import type { KeyState } from "../domain/submission-plan";

/**
 * 응답 키(D1). 답변/상태는 응답 저장소가 원본이고, 여기에는 유니크·멱등·동시성 제어만 둔다.
 */

export type SubmissionKeyRow = typeof submissionKeys.$inferSelect;

/**
 * (formId, identityHash) 기준 원자적 claim. 없으면 새 키(revision 1), 있으면 revision을 올린다.
 * 같은 식별값이 동시에 들어와도 D1 유니크 인덱스가 키를 하나로 만든다.
 */
export async function claimKey(input: {
	formId: string;
	id: string;
	identityHash: string;
	now: number;
}): Promise<KeyState> {
	const [row] = await db
		.insert(submissionKeys)
		.values({
			id: input.id,
			formId: input.formId,
			identityHash: input.identityHash,
			createdAt: input.now,
		})
		.onConflictDoUpdate({
			target: [submissionKeys.formId, submissionKeys.identityHash],
			set: { revision: sql`${submissionKeys.revision} + 1` },
		})
		.returning({
			id: submissionKeys.id,
			revision: submissionKeys.revision,
			createdAt: submissionKeys.createdAt,
			storedAt: submissionKeys.storedAt,
		});
	if (!row) {
		throw new Error("submission_keys claim이 행을 반환하지 않았습니다");
	}
	return row;
}

/** 저장소에 저장된 적 있는 키인지 (없거나 저장 전 실패한 키는 응답이 존재하지 않는다) */
export function isStoredKey(
	key: SubmissionKeyRow | undefined,
): key is SubmissionKeyRow & { storedAt: number } {
	return key !== undefined && key.storedAt !== null;
}

export async function findKey(
	id: string,
): Promise<SubmissionKeyRow | undefined> {
	return await db
		.select()
		.from(submissionKeys)
		.where(eq(submissionKeys.id, id))
		.get();
}

/** 저장소에 한 번이라도 저장된 키 (목록) */
export async function listStoredKeys(
	formId: string,
): Promise<SubmissionKeyRow[]> {
	return await db
		.select()
		.from(submissionKeys)
		.where(
			and(
				eq(submissionKeys.formId, formId),
				isNotNull(submissionKeys.storedAt),
			),
		);
}

/** 쓰기 임대 락 획득. 다른 요청이 같은 응답을 쓰는 중이면 null, 성공 시 임대 만료 시각(토큰) 반환 */
export async function acquireWriteLock(
	id: string,
	now: number,
	ttlMs: number,
): Promise<number | null> {
	const leaseUntil = now + ttlMs;
	const rows = await db
		.update(submissionKeys)
		.set({ writeLockUntil: leaseUntil })
		.where(
			and(
				eq(submissionKeys.id, id),
				or(
					isNull(submissionKeys.writeLockUntil),
					lt(submissionKeys.writeLockUntil, now),
				),
			),
		)
		.returning({ id: submissionKeys.id });
	return rows.length === 1 ? leaseUntil : null;
}

/** 저장 성공: 첫 저장 시각을 남기고(이미 있으면 유지) 자신이 잡은 임대 락만 푼다 */
export async function markStored(
	id: string,
	now: number,
	leaseUntil: number,
): Promise<void> {
	await db
		.update(submissionKeys)
		.set({
			storedAt: sql`coalesce(${submissionKeys.storedAt}, ${now})`,
			writeLockUntil: sql`case when ${submissionKeys.writeLockUntil} = ${leaseUntil} then null else ${submissionKeys.writeLockUntil} end`,
		})
		.where(eq(submissionKeys.id, id));
}

/** 자신이 잡은 임대 락만 해제한다 (만료 후 다른 요청이 잡은 새 락은 건드리지 않는다) */
export async function releaseWriteLock(
	id: string,
	leaseUntil: number,
): Promise<void> {
	await db
		.update(submissionKeys)
		.set({ writeLockUntil: null })
		.where(
			and(
				eq(submissionKeys.id, id),
				eq(submissionKeys.writeLockUntil, leaseUntil),
			),
		);
}

export type MessageLogInsert = typeof messageLog.$inferInsert;

/**
 * 발송 전 멱등 키를 원자적으로 선점한다 (TOCTOU 중복 발송 방지).
 * 이미 같은 키가 있으면 false.
 */
export async function claimDelivery(row: MessageLogInsert): Promise<boolean> {
	const rows = await db
		.insert(messageLog)
		.values(row)
		.onConflictDoNothing({ target: messageLog.idempotencyKey })
		.returning({ id: messageLog.id });
	return rows.length === 1;
}

/** 외부 발송 성공 후 공급자 메시지 ID 기록 */
export async function completeDelivery(
	id: string,
	providerMessageId: string | null,
): Promise<void> {
	await db
		.update(messageLog)
		.set({ providerMessageId })
		.where(eq(messageLog.id, id));
}

/** 재시도 가능한 발송 실패 시 선점 행을 해제해 다음 큐 재시도가 보낼 수 있게 한다 */
export async function releaseDeliveryClaim(id: string): Promise<void> {
	await db.delete(messageLog).where(eq(messageLog.id, id));
}
