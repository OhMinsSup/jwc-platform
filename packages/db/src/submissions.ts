import { and, eq, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm";

import type { Database } from "./client";
import type { PublishedFormRow } from "./forms";
import { forms, formVersions, PUBLISHED_FORM_COLUMNS } from "./schema/forms";
import { messageLog, submissionKeys } from "./schema/submissions";

/**
 * 응답 키와 SMS 발송 기록(D1). 답변/납입 원본은 응답 저장소이며, 여기에는 유니크·멱등·동시성 제어만 둔다.
 */

export type SubmissionKeyRow = typeof submissionKeys.$inferSelect;
export interface StoredSubmissionWithFormRow extends PublishedFormRow {
	key: SubmissionKeyRow & { storedAt: number };
}
type MessageLogInsert = typeof messageLog.$inferInsert;

interface ClaimedSubmissionKey {
	createdAt: number;
	id: string;
	revision: number;
	storedAt: number | null;
}

interface WriteLockGrant {
	leaseUntil: number;
	storedAt: number | null;
}

/** 저장소에 저장된 적 있는 키인지 (없거나 저장 전 실패한 키는 응답이 존재하지 않는다) */
export function isStoredKey(
	key: SubmissionKeyRow | undefined,
): key is SubmissionKeyRow & { storedAt: number } {
	return key !== undefined && key.storedAt !== null;
}

export interface ClaimKeyInput {
	/** 기존 신청을 수정할 때만 전달하는 열람 권한 토큰 (없으면 신규 제출만 허용) */
	editId?: string;
	formId: string;
	id: string;
	identityHash: string;
	now: number;
}

async function claimEditKey(
	db: Database,
	input: ClaimKeyInput & { editId: string },
): Promise<ClaimedSubmissionKey | null> {
	const [row] = await db
		.update(submissionKeys)
		.set({ revision: sql`${submissionKeys.revision} + 1` })
		.where(
			and(
				eq(submissionKeys.id, input.editId),
				eq(submissionKeys.formId, input.formId),
				eq(submissionKeys.identityHash, input.identityHash),
				isNotNull(submissionKeys.storedAt),
			),
		)
		.returning({
			id: submissionKeys.id,
			revision: submissionKeys.revision,
			createdAt: submissionKeys.createdAt,
			storedAt: submissionKeys.storedAt,
		});
	return row ?? null;
}

async function claimKey(
	db: Database,
	input: ClaimKeyInput,
): Promise<ClaimedSubmissionKey | null> {
	if (input.editId !== undefined) {
		return await claimEditKey(db, { ...input, editId: input.editId });
	}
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
			setWhere: isNull(submissionKeys.storedAt),
		})
		.returning({
			id: submissionKeys.id,
			revision: submissionKeys.revision,
			createdAt: submissionKeys.createdAt,
			storedAt: submissionKeys.storedAt,
		});
	return row ?? null;
}

async function acquireWriteLock(
	db: Database,
	id: string,
	now: number,
	ttlMs: number,
): Promise<WriteLockGrant | null> {
	const leaseUntil = now + ttlMs;
	const [row] = await db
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
		.returning({ storedAt: submissionKeys.storedAt });
	return row ? { leaseUntil, storedAt: row.storedAt } : null;
}

async function markStored(
	db: Database,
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

async function releaseWriteLock(
	db: Database,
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

async function claimDelivery(
	db: Database,
	row: MessageLogInsert,
): Promise<boolean> {
	const rows = await db
		.insert(messageLog)
		.values(row)
		.onConflictDoNothing({ target: messageLog.idempotencyKey })
		.returning({ id: messageLog.id });
	return rows.length === 1;
}

async function claimPaymentPushNotification(
	db: Database,
	id: string,
	now: number,
): Promise<boolean> {
	const rows = await db
		.update(submissionKeys)
		.set({ paymentPushNotifiedAt: now })
		.where(
			and(
				eq(submissionKeys.id, id),
				isNull(submissionKeys.paymentPushNotifiedAt),
			),
		)
		.returning({ id: submissionKeys.id });
	return rows.length === 1;
}

async function releasePaymentPushNotification(
	db: Database,
	id: string,
	claimedAt: number,
): Promise<void> {
	await db
		.update(submissionKeys)
		.set({ paymentPushNotifiedAt: null })
		.where(
			and(
				eq(submissionKeys.id, id),
				eq(submissionKeys.paymentPushNotifiedAt, claimedAt),
			),
		);
}

/** 저장된 키 중 식별 해시가 목록에 있는 것 (해시에 formId가 들어 있어 폼을 넘나들어 찾는다) */
async function listStoredKeysByIdentity(
	db: Database,
	identityHashes: readonly string[],
): Promise<SubmissionKeyRow[]> {
	if (identityHashes.length === 0) {
		return [];
	}
	return await db
		.select()
		.from(submissionKeys)
		.where(
			and(
				inArray(submissionKeys.identityHash, [...identityHashes]),
				isNotNull(submissionKeys.storedAt),
			),
		);
}

/** 저장된 응답 키와 발행된 폼·버전을 단일 JOIN으로 읽는다 (draftDefinition 제외) */
async function findStoredSubmissionWithForm(
	db: Database,
	id: string,
): Promise<StoredSubmissionWithFormRow | undefined> {
	const row = await db
		.select({
			key: submissionKeys,
			form: PUBLISHED_FORM_COLUMNS,
			version: formVersions,
		})
		.from(submissionKeys)
		.innerJoin(forms, eq(submissionKeys.formId, forms.id))
		.innerJoin(formVersions, eq(forms.publishedVersionId, formVersions.id))
		.where(and(eq(submissionKeys.id, id), isNotNull(submissionKeys.storedAt)))
		.get();
	if (!(row && isStoredKey(row.key))) {
		return undefined;
	}
	return { key: row.key, form: row.form, version: row.version };
}

export function createSubmissionsRepository(db: Database) {
	return {
		claimKey: (input: ClaimKeyInput) => claimKey(db, input),
		findKey: (id: string): Promise<SubmissionKeyRow | undefined> =>
			db.select().from(submissionKeys).where(eq(submissionKeys.id, id)).get(),
		findStoredSubmissionWithForm: (id: string) =>
			findStoredSubmissionWithForm(db, id),
		listStoredKeys: (formId: string): Promise<SubmissionKeyRow[]> =>
			db
				.select()
				.from(submissionKeys)
				.where(
					and(
						eq(submissionKeys.formId, formId),
						isNotNull(submissionKeys.storedAt),
					),
				),
		listStoredKeysByIdentity: (identityHashes: readonly string[]) =>
			listStoredKeysByIdentity(db, identityHashes),
		acquireWriteLock: (id: string, now: number, ttlMs: number) =>
			acquireWriteLock(db, id, now, ttlMs),
		markStored: (id: string, now: number, leaseUntil: number) =>
			markStored(db, id, now, leaseUntil),
		releaseWriteLock: (id: string, leaseUntil: number) =>
			releaseWriteLock(db, id, leaseUntil),
		claimDelivery: (row: MessageLogInsert) => claimDelivery(db, row),
		completeDelivery: async (
			id: string,
			providerMessageId: string | null,
		): Promise<void> => {
			await db
				.update(messageLog)
				.set({ providerMessageId })
				.where(eq(messageLog.id, id));
		},
		releaseDeliveryClaim: async (id: string): Promise<void> => {
			await db.delete(messageLog).where(eq(messageLog.id, id));
		},
		claimPaymentPushNotification: (id: string, now: number) =>
			claimPaymentPushNotification(db, id, now),
		releasePaymentPushNotification: (id: string, claimedAt: number) =>
			releasePaymentPushNotification(db, id, claimedAt),
	};
}
