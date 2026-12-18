import { and, eq, gt, isNull, lt, sql } from "drizzle-orm";

import type { Database } from "./client";
import { lookupVerifications } from "./schema/security";

/** 인증번호 1건당 허용하는 최대 오입력 횟수 */
export const MAX_LOOKUP_CODE_ATTEMPTS = 3;

export interface LookupVerificationInsert {
	codeHash: string;
	createdAt: number;
	expiresAt: number;
	id: string;
	nameHash: string;
	phoneHash: string;
}

export interface LookupVerificationCheck {
	codeHash: string;
	id: string;
	nameHash: string;
	now: number;
	phoneHash: string;
}

/**
 * 같은 번호의 미사용 이전 인증번호를 만료시키고 새 인증번호를 발급한다.
 * 코드·이름·전화번호는 모두 HMAC 해시만 저장한다.
 */
async function issueVerification(
	db: Database,
	row: LookupVerificationInsert,
): Promise<void> {
	await db.batch([
		db
			.update(lookupVerifications)
			.set({ usedAt: row.createdAt })
			.where(
				and(
					eq(lookupVerifications.phoneHash, row.phoneHash),
					isNull(lookupVerifications.usedAt),
				),
			),
		db.insert(lookupVerifications).values({ ...row, attempts: 0 }),
	]);
}

/**
 * 인증번호를 원자적으로 검증·소비한다 (1회용, 만료·3회 실패 시 거절).
 * 일치하지 않으면 유효한 미사용 행의 시도 횟수를 1 올린다.
 */
async function verifyAndConsume(
	db: Database,
	input: LookupVerificationCheck,
): Promise<boolean> {
	const claimed = await db
		.update(lookupVerifications)
		.set({ usedAt: input.now })
		.where(
			and(
				eq(lookupVerifications.id, input.id),
				eq(lookupVerifications.phoneHash, input.phoneHash),
				eq(lookupVerifications.nameHash, input.nameHash),
				eq(lookupVerifications.codeHash, input.codeHash),
				isNull(lookupVerifications.usedAt),
				gt(lookupVerifications.expiresAt, input.now),
				lt(lookupVerifications.attempts, MAX_LOOKUP_CODE_ATTEMPTS),
			),
		)
		.returning({ id: lookupVerifications.id });
	if (claimed.length > 0) {
		return true;
	}
	await db
		.update(lookupVerifications)
		.set({ attempts: sql`${lookupVerifications.attempts} + 1` })
		.where(
			and(
				eq(lookupVerifications.id, input.id),
				isNull(lookupVerifications.usedAt),
				gt(lookupVerifications.expiresAt, input.now),
				lt(lookupVerifications.attempts, MAX_LOOKUP_CODE_ATTEMPTS),
			),
		);
	return false;
}

export function createLookupVerificationsRepository(db: Database) {
	return {
		issue: (row: LookupVerificationInsert) => issueVerification(db, row),
		verifyAndConsume: (input: LookupVerificationCheck) =>
			verifyAndConsume(db, input),
		deleteExpired: async (now: number): Promise<void> => {
			await db
				.delete(lookupVerifications)
				.where(lt(lookupVerifications.expiresAt, now));
		},
	};
}
