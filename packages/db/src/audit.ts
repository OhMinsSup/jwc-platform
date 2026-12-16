import { desc, eq } from "drizzle-orm";

import type { Database } from "./client";
import { user } from "./schema/auth";
import { auditLog } from "./schema/security";

type AuditInsert = typeof auditLog.$inferInsert;

export interface AuditListRow {
	action: string;
	actorId: string;
	/** 작업한 관리자 이름 (계정이 지워졌으면 null) */
	actorName: string | null;
	at: number;
	id: string;
	targetId: string;
	targetType: string;
}

export function createAuditRepository(db: Database) {
	return {
		insert: async (row: AuditInsert): Promise<void> => {
			await db.insert(auditLog).values(row);
		},
		listRecent: (limit: number): Promise<AuditListRow[]> =>
			db
				.select({
					id: auditLog.id,
					actorId: auditLog.actorId,
					actorName: user.name,
					action: auditLog.action,
					targetType: auditLog.targetType,
					targetId: auditLog.targetId,
					at: auditLog.at,
				})
				.from(auditLog)
				.leftJoin(user, eq(user.id, auditLog.actorId))
				.orderBy(desc(auditLog.at))
				.limit(limit),
	};
}
