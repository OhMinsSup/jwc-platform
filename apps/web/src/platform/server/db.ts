import { createAdminInvitesRepository } from "@jwc/db/admin-invites";
import { createAuditRepository } from "@jwc/db/audit";
import { createFormsRepository } from "@jwc/db/forms";
import { createLookupVerificationsRepository } from "@jwc/db/lookup-verifications";
import { createPushSubscriptionsRepository } from "@jwc/db/push-subscriptions";
import { createRateLimitStore } from "@jwc/db/rate-limit";
import { createSubmissionsRepository } from "@jwc/db/submissions";
import { db } from "void/db";

/**
 * apps/web의 유일한 `void/db` 진입점.
 * 모든 D1 쿼리 구현은 `@jwc/db`에 두고, 앱은 여기서 바인딩한 저장소만 import해 사용한다.
 */
export function authDatabase() {
	return db;
}

export const formsRepo = createFormsRepository(db);
export const submissionsRepo = createSubmissionsRepository(db);
export const pushSubscriptionsRepo = createPushSubscriptionsRepository(db);
export const adminInvitesRepo = createAdminInvitesRepository(db);
export const auditRepo = createAuditRepository(db);
export const lookupVerificationsRepo = createLookupVerificationsRepository(db);
export const rateLimitStore = createRateLimitStore(db);
