import { defineScheduled } from "void";

import { lookupVerificationsRepo } from "../src/platform/server/db";
import { cleanupRateLimits } from "../src/platform/server/security/rate-limit";
import { observeTask } from "../src/platform/server/telemetry/worker";

/** 매일 00:30 UTC = 09:30 KST (Asia/Seoul은 DST 없음). void가 정적으로 읽으므로 리터럴이어야 한다. */
export const cron = "30 0 * * *";

/** 지난 속도 제한 카운터와 만료된 신청 내역 인증번호를 정리한다. */
export default defineScheduled((controller) =>
	observeTask(`cron:${cron}`, async () => {
		await cleanupRateLimits(controller.scheduledTime);
		await lookupVerificationsRepo.deleteExpired(controller.scheduledTime);
	}),
);
