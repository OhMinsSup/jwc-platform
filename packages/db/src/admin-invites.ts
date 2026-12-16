import { and, count, desc, eq, gt, isNull } from "drizzle-orm";

import type { Database } from "./client";
import { user } from "./schema/auth";
import { adminInvites } from "./schema/security";

/**
 * 관리자 초대(D1) + 가입 판단에 필요한 계정 사실(Better Auth user 테이블).
 * 코드 해시는 조회 결과로 내보내지 않는다.
 */

type InviteInsert = typeof adminInvites.$inferInsert;

interface InviteListRow {
	createdAt: number;
	email: string;
	expiresAt: number;
	id: string;
	usedAt: number | null;
}

async function claimInvite(
	db: Database,
	input: { codeHash: string; email: string; now: number },
): Promise<string | null> {
	const rows = await db
		.update(adminInvites)
		.set({ usedAt: input.now })
		.where(
			and(
				eq(adminInvites.codeHash, input.codeHash),
				eq(adminInvites.email, input.email),
				isNull(adminInvites.usedAt),
				gt(adminInvites.expiresAt, input.now),
			),
		)
		.returning({ id: adminInvites.id });
	return rows[0]?.id ?? null;
}

async function countUsers(db: Database): Promise<number> {
	const row = await db.select({ total: count() }).from(user).get();
	return row?.total ?? 0;
}

async function userExistsByEmail(
	db: Database,
	email: string,
): Promise<boolean> {
	const row = await db
		.select({ id: user.id })
		.from(user)
		.where(eq(user.email, email))
		.get();
	return row !== undefined;
}

export function createAdminInvitesRepository(db: Database) {
	return {
		insertInvite: async (row: InviteInsert): Promise<void> => {
			await db.insert(adminInvites).values(row);
		},
		claimInvite: (input: { codeHash: string; email: string; now: number }) =>
			claimInvite(db, input),
		unclaimInvite: async (id: string): Promise<void> => {
			await db
				.update(adminInvites)
				.set({ usedAt: null })
				.where(eq(adminInvites.id, id));
		},
		listRecentInvites: (limit: number): Promise<InviteListRow[]> =>
			db
				.select({
					id: adminInvites.id,
					email: adminInvites.email,
					createdAt: adminInvites.createdAt,
					expiresAt: adminInvites.expiresAt,
					usedAt: adminInvites.usedAt,
				})
				.from(adminInvites)
				.orderBy(desc(adminInvites.createdAt))
				.limit(limit),
		countUsers: () => countUsers(db),
		userExistsByEmail: (email: string) => userExistsByEmail(db, email),
	};
}
